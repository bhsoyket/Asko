import {
  callTurnSchema,
  messageLanguage,
  type VoiceSearchRequest,
  voiceSearchRequestSchema,
  type VoiceSearchResponse,
  type VoiceSession,
  type VoiceSessionRequest,
  voiceSessionRequestSchema,
  voiceToolRequestSchema,
  type VoiceToolResponse,
} from '@asko/shared';
import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpException,
  HttpStatus,
  Ip,
  Post,
} from '@nestjs/common';
import type { z } from 'zod';
import { AiService } from '../ai/ai.service.js';
import { RateLimitError } from '../ai/retry.js';
import { Public } from '../auth/auth.guard.js';
import { BotsService } from '../bots/bots.service.js';
import { DemoBots } from '../bots/demo-bots.js';
import { SiteGuard } from '../bots/site-guard.js';
import { todayInDhaka } from '../chat/prompts.js';
import { RetrievalService } from '../chat/retrieval.service.js';
import { ConversationsService } from '../inbox/conversations.service.js';
import { ToolsService } from '../inbox/tools.service.js';
import { VisitorLimiter } from '../limits/visitor-limiter.js';
import { UsageService } from '../usage/usage.service.js';
import { CallTokens } from './call-tokens.js';
import {
  searchResults,
  searchTool,
  voiceInstructions,
} from './voice-prompt.js';

/** Gemini allows 15 minutes of audio. A shop's question needs far less. */
export const MAX_CALL_MINUTES = 10;

/**
 * Calls in the widget. The browser streams audio to Gemini Live itself; this API only
 * hands out the token for one call and searches the documents when Gemini asks.
 * Starting a call counts as one message, and so does each search during it.
 */
@Public()
@Controller('voice')
export class VoiceController {
  constructor(
    private readonly bots: BotsService,
    private readonly demos: DemoBots,
    private readonly ai: AiService,
    private readonly retrieval: RetrievalService,
    private readonly visitors: VisitorLimiter,
    private readonly usage: UsageService,
    private readonly sites: SiteGuard,
    private readonly calls: CallTokens,
    private readonly tools: ToolsService,
    private readonly conversations: ConversationsService,
  ) {}

  @Post('session')
  @HttpCode(200)
  async session(
    @Body({ schema: voiceSessionRequestSchema }) request: VoiceSessionRequest,
    @Ip() ip: string,
    @Headers('origin') origin: string | undefined,
  ): Promise<VoiceSession> {
    const bot = this.demos.withPreview(
      await this.bots.get(request.botId),
      request.preview,
    );
    await this.sites.check(bot, origin);
    this.visitors.check(ip, bot.id);
    const giveBack = await this.usage.take(bot.id, 'messages');
    await this.sites.countMessage(bot.id, origin);

    const endsAt = new Date(Date.now() + MAX_CALL_MINUTES * 60_000);
    const liveToken = await this.orBusy(giveBack, () =>
      this.ai.liveToken({
        system: voiceInstructions({
          ownerInstructions: bot.systemPrompt,
          language: messageLanguage(bot.welcomeMessage) ?? 'English',
          today: todayInDhaka(),
        }),
        tools: [searchTool, ...this.tools.declarations(bot)],
        voice: bot.voice,
        endsAt,
      }),
    );
    return {
      liveToken,
      model: this.ai.liveModel,
      callToken: this.calls.issue(bot.id, endsAt),
      endsAt: endsAt.toISOString(),
    };
  }

  @Post('search')
  @HttpCode(200)
  async search(
    @Body({ schema: voiceSearchRequestSchema }) request: VoiceSearchRequest,
    @Ip() ip: string,
    @Headers('origin') origin: string | undefined,
  ): Promise<VoiceSearchResponse> {
    const bot = await this.bots.get(this.calls.botOf(request.callToken));
    await this.sites.check(bot, origin);
    this.visitors.check(ip, bot.id);
    const giveBack = await this.usage.take(bot.id, 'messages');
    const chunks = await this.orBusy(giveBack, () =>
      this.retrieval.search(bot.id, request.query),
    );
    return { results: searchResults(chunks) };
  }

  /** Ordering, a person to talk to, the shop's own system: as in the chat. */
  @Post('tool')
  @HttpCode(200)
  async tool(
    @Body({ schema: voiceToolRequestSchema })
    request: z.output<typeof voiceToolRequestSchema>,
    @Ip() ip: string,
    @Headers('origin') origin: string | undefined,
  ): Promise<VoiceToolResponse> {
    const bot = await this.bots.get(this.calls.botOf(request.callToken));
    await this.sites.check(bot, origin);
    this.visitors.check(ip, bot.id);
    return this.tools.run(bot, request.name, request.args);
  }

  /** Keeps each turn with the visitor's chat, for the owner to read. */
  @Post('turn')
  @HttpCode(204)
  async turn(
    @Body({ schema: callTurnSchema }) turn: z.output<typeof callTurnSchema>,
    @Headers('origin') origin: string | undefined,
  ): Promise<void> {
    const botId = this.calls.botOf(turn.callToken);
    if (!(await this.conversations.open(botId, turn.conversationId, origin))) {
      return;
    }
    await this.conversations.add(botId, turn.conversationId, {
      role: turn.role,
      content: turn.content,
      channel: 'call',
      unanswered: turn.role === 'assistant' && turn.unanswered,
    });
  }

  /** What failed does not count. */
  private async orBusy<T>(
    giveBack: () => Promise<void>,
    work: () => Promise<T>,
  ): Promise<T> {
    try {
      return await work();
    } catch (error) {
      await giveBack();
      if (!(error instanceof RateLimitError)) throw error;
      throw new HttpException(
        'The AI is busy right now. Please try again later.',
        HttpStatus.SERVICE_UNAVAILABLE,
        { cause: error },
      );
    }
  }
}
