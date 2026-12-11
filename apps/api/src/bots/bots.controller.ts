import {
  type Bot,
  botIdSchema,
  type BotSummary,
  type CreateBot,
  createBotSchema,
  type PublicBot,
  type UpdateBot,
  updateBotSchema,
} from '@asko/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { Public } from '../auth/auth.guard.js';
import { CurrentUserId } from '../auth/current-user.js';
import { BotsService } from './bots.service.js';

@Controller('bots')
export class BotsController {
  constructor(private readonly service: BotsService) {}

  @Get()
  list(@CurrentUserId() userId: string): Promise<BotSummary[]> {
    return this.service.list(userId);
  }

  @Post()
  create(
    @CurrentUserId() userId: string,
    @Body({ schema: createBotSchema }) body: CreateBot,
  ): Promise<Bot> {
    return this.service.create(userId, body);
  }

  @Get(':botId')
  get(@Param('botId', { schema: botIdSchema }) botId: string): Promise<Bot> {
    return this.service.get(botId);
  }

  @Public()
  @Get(':botId/public')
  getPublic(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Headers('origin') origin?: string,
  ): Promise<PublicBot> {
    return this.service.getPublic(botId, origin);
  }

  @Patch(':botId')
  update(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Body({ schema: updateBotSchema }) changes: UpdateBot,
  ): Promise<Bot> {
    return this.service.update(botId, changes);
  }

  @Delete(':botId')
  @HttpCode(204)
  remove(
    @Param('botId', { schema: botIdSchema }) botId: string,
  ): Promise<void> {
    return this.service.remove(botId);
  }
}
