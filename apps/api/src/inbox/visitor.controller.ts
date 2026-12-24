import {
  type CreateLeadResponse,
  createLeadSchema,
  type FeedbackRequest,
  feedbackRequestSchema,
} from '@asko/shared';
import { Body, Controller, Headers, HttpCode, Ip, Post } from '@nestjs/common';
import type { z } from 'zod';
import { Public } from '../auth/auth.guard.js';
import { BotsService } from '../bots/bots.service.js';
import { SiteGuard } from '../bots/site-guard.js';
import { VisitorLimiter } from '../limits/visitor-limiter.js';
import { ConversationsService } from './conversations.service.js';
import { LeadsService } from './leads.service.js';

/** The forms and the 👍 and 👎 buttons in the widget. */
@Public()
@Controller()
export class VisitorController {
  constructor(
    private readonly bots: BotsService,
    private readonly sites: SiteGuard,
    private readonly visitors: VisitorLimiter,
    private readonly leads: LeadsService,
    private readonly conversations: ConversationsService,
  ) {}

  @Post('leads')
  @HttpCode(201)
  async createLead(
    @Body({ schema: createLeadSchema }) lead: z.output<typeof createLeadSchema>,
    @Ip() ip: string,
    @Headers('origin') origin: string | undefined,
  ): Promise<CreateLeadResponse> {
    const bot = await this.bots.get(lead.botId);
    await this.sites.check(bot, origin);
    this.visitors.check(ip, bot.id);
    const { code } = await this.leads.create(lead);
    // Only the code: the visitor should not see the ids of other leads.
    return { ok: true, code };
  }

  /** Without the visitor limits: it changes only the visitor's own conversation. */
  @Post('feedback')
  @HttpCode(204)
  feedback(
    @Body({ schema: feedbackRequestSchema }) request: FeedbackRequest,
  ): Promise<void> {
    return this.conversations.feedback(request);
  }
}
