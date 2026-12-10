import type { AiService } from '../src/ai/ai.service.js';
import { EMBEDDING_DIMENSIONS } from '../src/db/schema.js';

type Ai = Pick<AiService, 'embedDocuments' | 'embedQuery' | 'transcribePages'>;

/** Stands in for Gemini. Tests never call the real API. */
export class FakeAi implements Ai {
  embedded: string[] = [];
  transcribedPages = 0;
  transcript = '';
  failure: Error | undefined;
  /** When set, embedding waits for it, so a test can look at the state halfway. */
  gate: Promise<void> | undefined;

  async embedDocuments(texts: string[]): Promise<number[][]> {
    await this.gate;
    if (this.failure) throw this.failure;
    this.embedded.push(...texts);
    return texts.map(() => unitVector());
  }

  async embedQuery(): Promise<number[]> {
    return unitVector();
  }

  async transcribePages(pages: Buffer[]): Promise<string> {
    this.transcribedPages += pages.length;
    return this.transcript;
  }
}

function unitVector(): number[] {
  return Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => +(i === 0));
}
