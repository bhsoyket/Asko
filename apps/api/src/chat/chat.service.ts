import type { Bot, ChatEvent, ChatMessage, ChatRequest } from '@asko/shared';
import { Injectable, Logger } from '@nestjs/common';
import { AiService } from '../ai/ai.service.js';
import { RateLimitError } from '../ai/retry.js';
import { filterImages } from './image-filter.js';
import { answerPrompt, imageQueryPrompt, rewritePrompt } from './prompts.js';
import { RetrievalService } from './retrieval.service.js';

const HISTORY_LENGTH = 6;

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly ai: AiService,
    private readonly retrieval: RetrievalService,
  ) {}

  /** Never throws: a failure becomes the last event of the stream. */
  async *answer(
    bot: Bot,
    request: ChatRequest,
    image: Buffer | undefined,
    signal: AbortSignal,
  ): AsyncGenerator<ChatEvent> {
    try {
      const history = recent(request.history);
      const query = await this.searchQuery(
        history,
        request.message,
        image,
        signal,
      );
      const chunks = image
        ? await this.retrieval.searchByPhoto(bot.id, query)
        : await this.retrieval.search(bot.id, query);
      const pieces = this.ai.stream(
        answerPrompt({
          ownerInstructions: bot.systemPrompt,
          history,
          message: request.message,
          image,
          chunks,
        }),
        signal,
      );
      const allowed = new Set(
        chunks.flatMap((c) => c.images.map((i) => i.url)),
      );
      let answered = false;
      for await (const text of filterImages(pieces, allowed)) {
        answered = true;
        yield { type: 'token', text };
      }
      // Gemini sends nothing when its safety filter blocks an answer.
      if (!answered) throw new Error('Gemini returned an empty answer');
      yield { type: 'done' };
    } catch (error) {
      if (signal.aborted) return;
      this.logger.error(`Chat with bot ${bot.id} failed`, error);
      yield {
        type: 'error',
        code: error instanceof RateLimitError ? 'busy' : 'failed',
      };
    }
  }

  /** "এটার দাম কত?" finds nothing until it says what "এটা" is. */
  private async searchQuery(
    history: ChatMessage[],
    message: string,
    image: Buffer | undefined,
    signal: AbortSignal,
  ): Promise<string> {
    if (!image && history.length === 0) return message;
    const query = await this.ai.complete(
      image
        ? imageQueryPrompt(history, message, image)
        : rewritePrompt(history, message),
      signal,
    );
    // An empty text cannot be embedded. A blocked photo without a message has none.
    return query || message || 'product photo';
  }
}

/** The last messages, starting with the customer as Gemini expects. */
function recent(history: ChatMessage[]): ChatMessage[] {
  const last = history.slice(-HISTORY_LENGTH);
  const firstUser = last.findIndex((m) => m.role === 'user');
  return firstUser === -1 ? [] : last.slice(firstUser);
}
