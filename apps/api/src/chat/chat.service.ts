import type {
  Bot,
  ChatAction,
  ChatEvent,
  ChatMessage,
  ChatRequest,
} from '@asko/shared';
import { Injectable, Logger } from '@nestjs/common';
import { AiService } from '../ai/ai.service.js';
import { RateLimitError } from '../ai/retry.js';
import { ConversationsService } from '../inbox/conversations.service.js';
import { ToolsService } from '../inbox/tools.service.js';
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
    private readonly conversations: ConversationsService,
    private readonly tools: ToolsService,
  ) {}

  /** Never throws: a failure becomes the last event of the stream. */
  async *answer(
    bot: Bot,
    request: ChatRequest,
    image: Buffer | undefined,
    signal: AbortSignal,
    origin?: string,
  ): AsyncGenerator<ChatEvent> {
    const kept = await this.keep(bot.id, request, image, origin);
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
      const actions: ChatAction[] = [];
      let unanswered = false;
      const pieces = this.ai.stream(
        answerPrompt({
          ownerInstructions: bot.systemPrompt,
          history,
          message: request.message,
          image,
          chunks,
        }),
        signal,
        {
          declarations: this.tools.declarations(bot),
          run: async (name, args) => {
            const result = await this.tools.run(bot, name, args);
            if (result.action) actions.push(result.action);
            if (result.unanswered) unanswered = true;
            return result.response;
          },
        },
      );
      const allowed = new Set(
        chunks.flatMap((c) => c.images.map((i) => i.url)),
      );
      let text = '';
      for await (const piece of filterImages(pieces, allowed)) {
        text += piece;
        yield { type: 'token', text: piece };
      }
      // Gemini sends nothing when its safety filter blocks an answer.
      if (!text) throw new Error('Gemini returned an empty answer');
      // The same form twice would only confuse.
      for (const action of new Map(actions.map((a) => [a.kind, a])).values()) {
        yield { type: 'action', action };
      }
      if (kept) {
        const id = await this.conversations.add(bot.id, kept, {
          role: 'assistant',
          content: text,
          channel: 'text',
          unanswered,
        });
        if (id !== undefined) yield { type: 'saved', id };
      }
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

  /** The conversation the question was kept in, if the visitor's widget keeps one. */
  private async keep(
    botId: string,
    request: ChatRequest,
    image: Buffer | undefined,
    origin: string | undefined,
  ): Promise<string | undefined> {
    const id = request.conversationId;
    if (!id) return undefined;
    try {
      if (!(await this.conversations.open(botId, id, origin))) return undefined;
    } catch (error) {
      this.logger.error(`Could not keep conversation ${id}`, error);
      return undefined;
    }
    await this.conversations.add(botId, id, {
      role: 'user',
      content: request.message || '📷',
      channel: 'text',
      hasPhoto: image !== undefined,
    });
    return id;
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
