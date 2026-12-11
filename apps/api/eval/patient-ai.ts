import { setTimeout as sleep } from 'node:timers/promises';
import { AiService } from '../src/ai/ai.service.js';
import { QuotaExhaustedError, RateLimitError } from '../src/ai/retry.js';

/** Nobody is waiting here, so it sits out the limit of 100 embeddings a minute. */
export class PatientAi extends AiService {
  private readonly vectors = new Map<string, number[]>();

  override async embedQuery(query: string): Promise<number[]> {
    for (;;) {
      try {
        const vector =
          this.vectors.get(query) ?? (await super.embedQuery(query));
        this.vectors.set(query, vector);
        return vector;
      } catch (error) {
        const isPerMinute =
          error instanceof RateLimitError &&
          !(error instanceof QuotaExhaustedError);
        if (!isPerMinute) throw error;
        await sleep(30_000);
      }
    }
  }
}
