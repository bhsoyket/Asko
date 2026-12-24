import {
  type ChatAction,
  MicrophoneError,
  type VoiceSession,
  type VoiceToolResponse,
} from '@asko/shared/browser';
import { describe, expect, it } from 'vitest';
import { HttpError } from '../api';
import type { CallAudio } from './audio';
import { type CallSocket, LiveCall } from './live-call';

const session: VoiceSession = {
  liveToken: 'auth_tokens/abc',
  model: 'live-model',
  callToken: 'call-1',
  endsAt: new Date(Date.now() + 600_000).toISOString(),
};

class FakeSocket implements CallSocket {
  sent: Record<string, unknown>[] = [];
  closed: number | undefined;
  private readonly listeners = new Map<string, ((event: never) => void)[]>();

  constructor(readonly url: string) {}
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close(code?: number) {
    this.closed = code;
  }
  addEventListener(type: string, listener: (event: never) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  emit(type: 'open' | 'message' | 'close', event: object = {}) {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event as never);
    }
  }
  receive(message: object) {
    const data = new TextEncoder().encode(JSON.stringify(message)).buffer;
    this.emit('message', { data });
  }
}

class FakeAudio implements CallAudio {
  played: string[] = [];
  muted = false;
  closed = false;
  interrupted = 0;
  speaking = false;
  onAudio: ((data: string, mimeType: string) => void) | undefined;
  onSpeakingChange: (speaking: boolean) => void = () => {};

  listen(onAudio: (data: string, mimeType: string) => void) {
    this.onAudio = onAudio;
  }
  setMuted(muted: boolean) {
    this.muted = muted;
  }
  play(data: string) {
    this.played.push(data);
  }
  interrupt() {
    this.interrupted++;
  }
  close() {
    this.closed = true;
  }
}

function setup({
  startCall = async () => session,
  openAudio,
  search = async (_token: string, query: string) => [`found ${query}`],
  runTool = async () => ({ response: { error: 'Unknown tool.' } }),
}: {
  startCall?: () => Promise<VoiceSession>;
  openAudio?: () => Promise<CallAudio>;
  search?: (token: string, query: string) => Promise<string[]>;
  runTool?: (
    token: string,
    name: string,
    args: Record<string, unknown>,
  ) => Promise<VoiceToolResponse>;
} = {}) {
  const audio = new FakeAudio();
  const sockets: FakeSocket[] = [];
  const turns: [string, string][] = [];
  const searches: [string, string][] = [];
  const unanswered: boolean[] = [];
  const actions: ChatAction[] = [];
  const call = new LiveCall({
    startCall,
    openAudio: openAudio ?? (async () => audio),
    search: async (token, query) => {
      searches.push([token, query]);
      return search(token, query);
    },
    connect: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
    runTool,
    onTurn: (role, text, turn) => {
      turns.push([role, text]);
      if (role === 'assistant') unanswered.push(turn.unanswered);
      expect(turn.callToken).toBe('call-1');
    },
    onAction: (action) => actions.push(action),
  });
  const socket = () => sockets.at(-1)!;
  async function connected() {
    await call.start();
    socket().emit('open');
    socket().receive({ setupComplete: {} });
  }
  return {
    call,
    audio,
    socket,
    sockets,
    turns,
    searches,
    unanswered,
    actions,
    connected,
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('LiveCall', () => {
  it('connects with the token, greets, and streams the microphone', async () => {
    const { call, audio, socket } = setup();
    const start = call.start();
    expect(call.get().phase).toBe('connecting');
    await start;
    expect(socket().url).toContain(
      'BidiGenerateContentConstrained?access_token=auth_tokens%2Fabc',
    );
    socket().emit('open');
    expect(socket().sent[0]).toEqual({ setup: { model: 'models/live-model' } });
    expect(audio.onAudio).toBeUndefined();

    socket().receive({ setupComplete: {} });
    expect(call.get().phase).toBe('listening');
    expect(socket().sent[1]).toEqual({
      realtimeInput: { text: '[call started]' },
    });
    audio.onAudio?.('AAAA', 'audio/pcm;rate=16000');
    expect(socket().sent[2]).toEqual({
      realtimeInput: {
        audio: { data: 'AAAA', mimeType: 'audio/pcm;rate=16000' },
      },
    });
  });

  it('plays the answer, shows who speaks, and adds each turn to the chat', async () => {
    const { call, audio, socket, turns, connected } = setup();
    await connected();
    socket().receive({
      serverContent: { inputTranscription: { text: 'দাম ' } },
    });
    socket().receive({
      serverContent: { inputTranscription: { text: 'কত?' } },
    });
    expect(call.get().caption).toBe('দাম কত?');
    socket().receive({
      serverContent: {
        modelTurn: { parts: [{ inlineData: { data: 'UE9N' } }] },
        outputTranscription: { text: '2450 টাকা।' },
      },
    });
    expect(audio.played).toEqual(['UE9N']);
    audio.onSpeakingChange(true);
    expect(call.get().phase).toBe('speaking');
    socket().receive({ serverContent: { turnComplete: true } });
    audio.onSpeakingChange(false);
    expect(call.get().phase).toBe('listening');
    expect(turns).toEqual([
      ['user', 'দাম কত?'],
      ['assistant', '2450 টাকা।'],
    ]);
  });

  it('stops talking at once when the visitor talks over it', async () => {
    const { audio, socket, turns, connected } = setup();
    await connected();
    socket().receive({
      serverContent: { outputTranscription: { text: 'আমাদের অনেক' } },
    });
    socket().receive({ serverContent: { interrupted: true } });
    expect(audio.interrupted).toBe(1);
    expect(turns).toEqual([['assistant', 'আমাদের অনেক…']]);
  });

  it('leaves out what Gemini wrote down in Hindi letters', async () => {
    const { socket, turns, connected } = setup();
    await connected();
    socket().receive({
      serverContent: {
        inputTranscription: { text: 'डू यू हैव शूज?' },
        outputTranscription: { text: 'Yes, we do.' },
        turnComplete: true,
      },
    });
    expect(turns).toEqual([['assistant', 'Yes, we do.']]);
  });

  it('searches the documents for Gemini, unless Gemini no longer wants it', async () => {
    const { socket, searches, connected } = setup();
    await connected();
    socket().receive({
      toolCall: {
        functionCalls: [
          { id: 'a', name: 'search_knowledge', args: { query: 'চপ্পল' } },
          { id: 'b', name: 'delete_everything', args: {} },
        ],
      },
    });
    await settle();
    expect(searches).toEqual([['call-1', 'চপ্পল']]);
    expect(socket().sent.at(-1)).toEqual({
      toolResponse: {
        functionResponses: [
          {
            id: 'a',
            name: 'search_knowledge',
            response: { results: ['found চপ্পল'] },
          },
          {
            id: 'b',
            name: 'delete_everything',
            response: { error: 'Unknown tool.' },
          },
        ],
      },
    });

    const count = socket().sent.length;
    socket().receive({
      toolCall: {
        functionCalls: [
          { id: 'c', name: 'search_knowledge', args: { query: 'x' } },
        ],
      },
    });
    socket().receive({ toolCallCancellation: { ids: ['c'] } });
    await settle();
    expect(socket().sent).toHaveLength(count);
  });

  it('runs the other tools on the API, shows their forms and notes what was not known', async () => {
    const calls: [string, string, Record<string, unknown>][] = [];
    const { socket, actions, unanswered, turns, connected } = setup({
      runTool: async (token, name, args) => {
        calls.push([token, name, args]);
        return name === 'start_order'
          ? {
              response: { ok: true },
              action: { kind: 'order', product: 'চপ্পল' },
            }
          : { response: { noted: true }, unanswered: true };
      },
    });
    await connected();
    socket().receive({
      toolCall: {
        functionCalls: [
          { id: 'a', name: 'start_order', args: { product: 'চপ্পল' } },
          { id: 'b', name: 'note_missing_info', args: { question: 'q' } },
        ],
      },
    });
    await settle();
    expect(calls).toEqual([
      ['call-1', 'start_order', { product: 'চপ্পল' }],
      ['call-1', 'note_missing_info', { question: 'q' }],
    ]);
    expect(actions).toEqual([{ kind: 'order', product: 'চপ্পল' }]);
    expect(socket().sent.at(-1)).toEqual({
      toolResponse: {
        functionResponses: [
          { id: 'a', name: 'start_order', response: { ok: true } },
          { id: 'b', name: 'note_missing_info', response: { noted: true } },
        ],
      },
    });

    socket().receive({
      serverContent: {
        outputTranscription: { text: 'জানা নেই' },
        turnComplete: true,
      },
    });
    socket().receive({
      serverContent: {
        outputTranscription: { text: 'আর কিছু?' },
        turnComplete: true,
      },
    });
    expect(turns.map(([, text]) => text)).toEqual(['জানা নেই', 'আর কিছু?']);
    expect(unanswered).toEqual([true, false]);
  });

  it('tells Gemini when the visitor mutes, and hangs up cleanly', async () => {
    const { call, audio, socket, connected } = setup();
    await connected();
    call.setMuted(true);
    expect(audio.muted).toBe(true);
    expect(call.get().muted).toBe(true);
    expect(socket().sent.at(-1)).toEqual({
      realtimeInput: { audioStreamEnd: true },
    });

    call.end();
    expect(call.get()).toMatchObject({ phase: 'ended', muted: false });
    expect(socket().closed).toBe(1000);
    expect(audio.closed).toBe(true);
    call.dismiss();
    expect(call.get().phase).toBe('idle');
  });

  it('says why a call could not start, so the visitor can type instead', async () => {
    const denied = setup({
      openAudio: async () => {
        throw new MicrophoneError('denied');
      },
    });
    await denied.call.start();
    expect(denied.call.get()).toMatchObject({
      phase: 'failed',
      problem: 'denied',
    });

    const busy = setup({
      startCall: async () => {
        throw new HttpError(503);
      },
    });
    await busy.call.start();
    expect(busy.call.get()).toMatchObject({ phase: 'failed', problem: 'busy' });
    await settle();
    expect(busy.audio.closed).toBe(true);

    const closed = setup({
      startCall: async () => {
        throw new HttpError(402);
      },
    });
    await closed.call.start();
    expect(closed.call.get()).toMatchObject({
      problem: 'refused',
      status: 402,
    });
  });

  it('reports a dropped line, but a normal end of time as ended', async () => {
    const dropped = setup();
    await dropped.call.start();
    dropped.socket().emit('close', { code: 1006 });
    expect(dropped.call.get()).toMatchObject({
      phase: 'failed',
      problem: 'dropped',
    });

    const timeUp = setup();
    await timeUp.connected();
    timeUp
      .socket()
      .receive({ serverContent: { inputTranscription: { text: 'হ্যালো' } } });
    timeUp.socket().emit('close', { code: 1000 });
    expect(timeUp.call.get().phase).toBe('ended');
    expect(timeUp.turns).toEqual([['user', 'হ্যালো']]);
  });

  it('ignores an old call after a new one started', async () => {
    const { call, sockets, turns, connected } = setup();
    await connected();
    const old = sockets[0]!;
    call.end();
    await connected();
    old.receive({
      serverContent: {
        outputTranscription: { text: 'old' },
        turnComplete: true,
      },
    });
    expect(turns).toEqual([]);
    expect(call.get().phase).toBe('listening');
  });
});
