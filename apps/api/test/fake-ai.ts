import type {
  AiService,
  LiveCall,
  Prompt,
  ToolBox,
} from '../src/ai/ai.service.js';
import { EMBEDDING_DIMENSIONS } from '../src/db/schema.js';

type Ai = Pick<
  AiService,
  | 'embedDocuments'
  | 'embedQuery'
  | 'transcribePages'
  | 'describeImage'
  | 'transcribeSpeech'
  | 'complete'
  | 'stream'
  | 'liveToken'
  | 'liveModel'
>;

/** Stands in for Gemini. Tests never call the real API. */
export class FakeAi implements Ai {
  // What it answers
  transcript = '';
  description = 'White panjabi\nবাংলায়: সাদা পাঞ্জাবি';
  rewritten = '';
  speech = '';
  answer: string[] = [];
  /** Tools the model calls before it answers. */
  toolCalls: { name: string; args?: Record<string, unknown> }[] = [];
  failure: Error | undefined;
  /** When set, calls wait for it, so a test can look at the state halfway. */
  gate: Promise<void> | undefined;

  // What it was asked
  queries: string[] = [];
  prompt: Prompt | undefined;
  rewritePrompt: Prompt | undefined;
  described: Buffer[] = [];
  heard: string[] = [];
  signal: AbortSignal | undefined;
  tools: ToolBox | undefined;
  toolResults: Record<string, unknown>[] = [];
  liveCalls: LiveCall[] = [];

  readonly liveModel = 'test-live';

  async embedDocuments(texts: string[]): Promise<number[][]> {
    await this.gate;
    if (this.failure) throw this.failure;
    return texts.map(() => unitVector());
  }

  async embedQuery(query: string): Promise<number[]> {
    if (this.failure) throw this.failure;
    this.queries.push(query);
    return unitVector();
  }

  async transcribePages(): Promise<string> {
    return this.transcript;
  }

  async describeImage(image: Buffer): Promise<string> {
    this.described.push(image);
    return this.description;
  }

  async transcribeSpeech(_audio: Buffer, mimeType: string): Promise<string> {
    if (this.failure) throw this.failure;
    this.heard.push(mimeType);
    return this.speech;
  }

  async liveToken(call: LiveCall): Promise<string> {
    if (this.failure) throw this.failure;
    this.liveCalls.push(call);
    return `auth_tokens/test-${this.liveCalls.length}`;
  }

  async complete(prompt: Prompt): Promise<string> {
    this.rewritePrompt = prompt;
    return this.rewritten;
  }

  async *stream(
    prompt: Prompt,
    signal: AbortSignal,
    tools?: ToolBox,
  ): AsyncGenerator<string> {
    this.prompt = prompt;
    this.signal = signal;
    this.tools = tools;
    for (const call of this.toolCalls) {
      this.toolResults.push((await tools?.run(call.name, call.args)) ?? {});
    }
    for (const piece of this.answer) {
      await this.gate;
      yield piece;
    }
  }
}

function unitVector(): number[] {
  return Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => +(i === 0));
}
