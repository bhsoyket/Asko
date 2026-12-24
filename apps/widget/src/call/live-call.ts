import {
  type ChatAction,
  MicrophoneError,
  Store,
  type VoiceSession,
  type VoiceToolResponse,
} from '@asko/shared/browser';
import { HttpError } from '../api';
import type { CallAudio } from './audio';

const LIVE_URL =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained';
const SEARCH_TOOL = 'search_knowledge';
const HINDI = /[\u0900-\u097F]/;

/**
 * `connecting` until Gemini is ready, then `listening` or `speaking` by turns.
 * `ended` and `failed` stay until the visitor closes the panel or calls again.
 */
export type CallPhase =
  'idle' | 'connecting' | 'listening' | 'speaking' | 'ended' | 'failed';

export type CallProblem =
  'denied' | 'unavailable' | 'refused' | 'busy' | 'dropped';

export interface CallState {
  phase: CallPhase;
  muted: boolean;
  problem?: CallProblem | undefined;
  /** The HTTP status when the API refused the call. */
  status?: number | undefined;
  /** What is being said right now, to read along. */
  caption: string;
}

/** The parts of a WebSocket a call uses, so tests can stand in for Gemini. */
export interface CallSocket {
  send(data: string): void;
  close(code?: number): void;
  addEventListener(type: 'open', listener: () => void): void;
  addEventListener(
    type: 'message',
    listener: (event: { data: unknown }) => void,
  ): void;
  addEventListener(
    type: 'close',
    listener: (event: { code: number }) => void,
  ): void;
}

export interface LiveCallOptions {
  startCall: () => Promise<VoiceSession>;
  search: (callToken: string, query: string) => Promise<string[]>;
  openAudio: () => Promise<CallAudio>;
  /** Every tool but the search: the order form, a person to talk to… */
  runTool: (
    callToken: string,
    name: string,
    args: Record<string, unknown>,
  ) => Promise<VoiceToolResponse>;
  connect?: (url: string) => CallSocket;
  /** Each finished turn, so it shows in the chat and a typed question can follow. */
  onTurn: (role: 'user' | 'assistant', text: string, turn: TurnInfo) => void;
  /** A form or button a tool asked for, shown in the chat during the call. */
  onAction: (action: ChatAction) => void;
}

export interface TurnInfo {
  callToken: string;
  /** The bot said it did not know. */
  unanswered: boolean;
}

/** What a message from Gemini says, read by hand so that zod is not needed. */
interface ServerMessage {
  setupComplete: boolean;
  content: ServerContent | undefined;
  functionCalls: FunctionCall[];
  cancelled: string[];
}

interface ServerContent {
  audio: string[];
  heard: string;
  said: string;
  interrupted: boolean;
  turnComplete: boolean;
}

interface FunctionCall {
  id: string | undefined;
  name: string;
  args: Record<string, unknown>;
}

const IDLE: CallState = { phase: 'idle', muted: false, caption: '' };

/** One call at a time with Gemini Live, straight from the browser. */
export class LiveCall extends Store<CallState> {
  private socket: CallSocket | undefined;
  private audio: CallAudio | undefined;
  /** Each call has its own, so the events of an old call are ignored. */
  private attempt = 0;
  private heard = '';
  private said = '';
  private callToken = '';
  /** Whether a tool said, during this turn, that the answer is not known. */
  private unanswered = false;
  private readonly cancelled = new Set<string>();

  constructor(private readonly options: LiveCallOptions) {
    super(IDLE);
  }

  get active(): boolean {
    const { phase } = this.get();
    return (
      phase === 'connecting' || phase === 'listening' || phase === 'speaking'
    );
  }

  /** Call it from the click, because of the sound (see openCallAudio). */
  async start(): Promise<void> {
    if (this.active) return;
    const attempt = ++this.attempt;
    this.set({ ...IDLE, phase: 'connecting' });
    const audioReady = this.options.openAudio();
    try {
      const [session, audio] = await Promise.all([
        this.options.startCall(),
        audioReady,
      ]);
      if (attempt !== this.attempt) {
        audio.close();
        return;
      }
      this.audio = audio;
      this.open(session, audio, attempt);
    } catch (error) {
      void audioReady.then((audio) => audio.close()).catch(() => {});
      if (attempt !== this.attempt) return;
      this.fail(problemOf(error), statusOf(error));
    }
  }

  setMuted(muted: boolean): void {
    if (!this.active) return;
    this.audio?.setMuted(muted);
    // Tells Gemini the visitor stopped, so it answers what it heard so far.
    if (muted) this.send({ realtimeInput: { audioStreamEnd: true } });
    this.update({ muted });
  }

  end(): void {
    if (!this.active) return;
    this.finish('ended');
  }

  /** Closes the panel, back to the chat. */
  dismiss(): void {
    if (this.active) this.finish('ended');
    this.set(IDLE);
  }

  private open(session: VoiceSession, audio: CallAudio, attempt: number) {
    const connect: (url: string) => CallSocket =
      this.options.connect ??
      ((url: string) => {
        const socket = new WebSocket(url);
        socket.binaryType = 'arraybuffer';
        return socket;
      });
    const socket = connect(
      `${LIVE_URL}?access_token=${encodeURIComponent(session.liveToken)}`,
    );
    this.socket = socket;
    this.callToken = session.callToken;
    let ready = false;
    const current = () => attempt === this.attempt;

    socket.addEventListener('open', () => {
      if (current()) this.send({ setup: { model: `models/${session.model}` } });
    });
    socket.addEventListener('close', ({ code }) => {
      if (!current()) return;
      // Gemini closes normally when the call reaches its time.
      if (ready && code === 1000) this.finish('ended');
      else this.fail('dropped');
    });
    socket.addEventListener('message', ({ data }) => {
      if (!current()) return;
      const message = parse(data);
      if (!message) return;
      if (message.setupComplete && !ready) {
        ready = true;
        this.update({ phase: audio.speaking ? 'speaking' : 'listening' });
        audio.onSpeakingChange = (speaking) => {
          if (current() && this.active) {
            this.update({ phase: speaking ? 'speaking' : 'listening' });
          }
        };
        audio.listen((chunk, mimeType) =>
          this.send({ realtimeInput: { audio: { data: chunk, mimeType } } }),
        );
        this.send({ realtimeInput: { text: '[call started]' } });
      }
      if (message.content) this.onContent(message.content, audio);
      if (message.functionCalls.length > 0) {
        void this.onToolCall(message.functionCalls, session);
      }
      for (const id of message.cancelled) this.cancelled.add(id);
    });
  }

  private onContent(content: ServerContent, audio: CallAudio) {
    if (content.interrupted) {
      // The visitor is talking: stop at once, and keep what was said so far.
      audio.interrupt();
      this.said = this.said.trim() && `${this.said.trim()}…`;
      this.endTurn();
    }
    for (const data of content.audio) audio.play(data);
    if (content.heard) {
      this.heard += content.heard;
      this.update({ caption: this.heard.trim() });
    }
    if (content.said) {
      this.said += content.said;
      this.update({ caption: this.said.trim() });
    }
    if (content.turnComplete) this.endTurn();
  }

  private async onToolCall(
    functionCalls: FunctionCall[],
    session: VoiceSession,
  ) {
    const attempt = this.attempt;
    const responses = await Promise.all(
      functionCalls.map(async ({ id, name, args }) => {
        if (name !== SEARCH_TOOL) return this.runTool(id, name, args, session);
        const { query } = args;
        if (typeof query !== 'string') {
          return { id, name, response: { error: 'Unknown tool.' } };
        }
        try {
          const results = await this.options.search(session.callToken, query);
          return { id, name, response: { results } };
        } catch {
          return {
            id,
            name,
            response: { error: 'The search is not available right now.' },
          };
        }
      }),
    );
    if (attempt !== this.attempt || !this.active) return;
    const wanted = responses.filter((r) => !r.id || !this.cancelled.has(r.id));
    if (wanted.length > 0) {
      this.send({ toolResponse: { functionResponses: wanted } });
    }
  }

  private async runTool(
    id: string | undefined,
    name: string,
    args: Record<string, unknown>,
    session: VoiceSession,
  ) {
    const attempt = this.attempt;
    try {
      const result = await this.options.runTool(session.callToken, name, args);
      if (attempt === this.attempt) {
        if (result.unanswered) this.unanswered = true;
        if (result.action) this.options.onAction(result.action);
      }
      return { id, name, response: result.response };
    } catch {
      return {
        id,
        name,
        response: { error: 'This is not available right now.' },
      };
    }
  }

  /** The visitor's words come first, also when Gemini wrote them down late. */
  private endTurn() {
    const heard = this.heard.trim();
    const said = this.said.trim();
    const turn = { callToken: this.callToken, unanswered: false };
    this.heard = '';
    this.said = '';
    // Gemini sometimes writes Bangla or English speech in Hindi letters.
    if (heard && !HINDI.test(heard)) this.options.onTurn('user', heard, turn);
    if (said) {
      this.options.onTurn('assistant', said, {
        ...turn,
        unanswered: this.unanswered,
      });
      this.unanswered = false;
    }
  }

  private send(message: object) {
    try {
      this.socket?.send(JSON.stringify(message));
    } catch {
      // Closing. The close event says how the call ended.
    }
  }

  private finish(
    phase: 'ended' | 'failed',
    problem?: CallProblem,
    status?: number,
  ) {
    this.attempt++;
    this.endTurn();
    const { socket, audio } = this;
    this.socket = undefined;
    this.audio = undefined;
    this.cancelled.clear();
    if (socket) {
      // Its events are ignored from now on, because the attempt changed.
      socket.close(1000);
    }
    audio?.close();
    this.set({ phase, muted: false, problem, status, caption: '' });
  }

  private fail(problem: CallProblem, status?: number) {
    this.finish('failed', problem, status);
  }

  private update(change: Partial<CallState>) {
    this.set({ ...this.get(), ...change });
  }
}

function parse(data: unknown): ServerMessage | undefined {
  let json: unknown;
  try {
    if (typeof data === 'string') json = JSON.parse(data);
    else if (data instanceof ArrayBuffer) {
      json = JSON.parse(new TextDecoder().decode(data));
    } else return undefined;
  } catch {
    return undefined;
  }
  const content = get(json, 'serverContent');
  return {
    setupComplete: get(json, 'setupComplete') !== undefined,
    content:
      content === undefined
        ? undefined
        : {
            audio: list(get(get(content, 'modelTurn'), 'parts'))
              .map((part) => text(get(get(part, 'inlineData'), 'data')))
              .filter(Boolean),
            heard: text(get(get(content, 'inputTranscription'), 'text')),
            said: text(get(get(content, 'outputTranscription'), 'text')),
            interrupted: get(content, 'interrupted') === true,
            turnComplete: get(content, 'turnComplete') === true,
          },
    functionCalls: list(get(get(json, 'toolCall'), 'functionCalls')).map(
      (call) => ({
        id: text(get(call, 'id')) || undefined,
        name: text(get(call, 'name')),
        args: record(get(call, 'args')),
      }),
    ),
    cancelled: list(get(get(json, 'toolCallCancellation'), 'ids'))
      .map(text)
      .filter(Boolean),
  };
}

function get(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? Reflect.get(value, key)
    : undefined;
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : {};
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function statusOf(error: unknown): number | undefined {
  return error instanceof HttpError ? error.status : undefined;
}

function problemOf(error: unknown): CallProblem {
  if (error instanceof MicrophoneError) return error.reason;
  const status = statusOf(error);
  if (status === 503) return 'busy';
  if (status !== undefined) return 'refused';
  return 'dropped';
}
