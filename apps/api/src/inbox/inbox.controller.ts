import {
  botIdSchema,
  type ConversationFilter,
  conversationFilterSchema,
  conversationIdSchema,
  type ConversationPage,
  type Insights,
  type Lead,
  type LeadKind,
  leadKindSchema,
  type StoredMessage,
  type UpdateLead,
  updateLeadSchema,
} from '@asko/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Patch,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { ConversationsService } from './conversations.service.js';
import { LeadsService } from './leads.service.js';

const leadIdSchema = z.uuid();

/** What visitors said and left, for the owner of the bot. */
@Controller('bots/:botId')
export class InboxController {
  constructor(
    private readonly conversations: ConversationsService,
    private readonly leads: LeadsService,
  ) {}

  @Get('conversations')
  listConversations(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Query('filter', { schema: conversationFilterSchema })
    filter: ConversationFilter,
    @Query('before', { schema: z.string().max(100).optional() })
    before?: string,
  ): Promise<ConversationPage> {
    return this.conversations.list(botId, filter, before);
  }

  @Get('conversations/:conversationId')
  getConversation(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Param('conversationId', { schema: conversationIdSchema }) id: string,
  ): Promise<StoredMessage[]> {
    return this.conversations.messages(botId, id);
  }

  @Delete('conversations/:conversationId')
  @HttpCode(204)
  removeConversation(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Param('conversationId', { schema: conversationIdSchema }) id: string,
  ): Promise<void> {
    return this.conversations.remove(botId, id);
  }

  @Get('insights')
  insights(
    @Param('botId', { schema: botIdSchema }) botId: string,
  ): Promise<Insights> {
    return this.conversations.insights(botId);
  }

  @Get('leads')
  listLeads(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Query('kind', { schema: leadKindSchema.optional() }) kind?: LeadKind,
  ): Promise<Lead[]> {
    return this.leads.list(botId, kind);
  }

  /** Every order and request, for Excel or Google Sheets. */
  @Get('leads.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="asko-orders.csv"')
  leadsCsv(
    @Param('botId', { schema: botIdSchema }) botId: string,
  ): Promise<string> {
    return this.leads.csv(botId);
  }

  @Patch('leads/:leadId')
  updateLead(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Param('leadId', { schema: leadIdSchema }) leadId: string,
    @Body({ schema: updateLeadSchema }) { status }: UpdateLead,
  ): Promise<Lead> {
    return this.leads.setStatus(botId, leadId, status);
  }

  @Delete('leads/:leadId')
  @HttpCode(204)
  removeLead(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Param('leadId', { schema: leadIdSchema }) leadId: string,
  ): Promise<void> {
    return this.leads.remove(botId, leadId);
  }
}
