import {
  type Bot,
  botIdSchema,
  type BotSite,
  type BotSummary,
  type CreateBot,
  type DemoBot,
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
import { DemoBots } from './demo-bots.js';
import { SiteGuard } from './site-guard.js';

@Controller('bots')
export class BotsController {
  constructor(
    private readonly service: BotsService,
    private readonly sites: SiteGuard,
    private readonly demos: DemoBots,
  ) {}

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

  /** For the home page, where visitors look at the settings of an example bot. */
  @Public()
  @Get(':botId/demo-settings')
  getDemoSettings(
    @Param('botId', { schema: botIdSchema }) botId: string,
  ): Promise<DemoBot> {
    return this.demos.describe(botId);
  }

  @Public()
  @Get(':botId/public')
  async getPublic(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Headers('origin') origin?: string,
  ): Promise<PublicBot> {
    await this.sites.check(await this.service.get(botId), origin);
    return this.service.getPublic(botId);
  }

  @Get(':botId/sites')
  listSites(
    @Param('botId', { schema: botIdSchema }) botId: string,
  ): Promise<BotSite[]> {
    return this.sites.list(botId);
  }

  @Patch(':botId')
  update(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Body({ schema: updateBotSchema }) changes: UpdateBot,
  ): Promise<Bot> {
    return this.service.update(botId, changes);
  }

  @Post(':botId/order-api-secret')
  @HttpCode(200)
  newOrderApiSecret(
    @Param('botId', { schema: botIdSchema }) botId: string,
  ): Promise<Bot> {
    return this.service.newOrderApiSecret(botId);
  }

  @Delete(':botId')
  @HttpCode(204)
  remove(
    @Param('botId', { schema: botIdSchema }) botId: string,
  ): Promise<void> {
    return this.service.remove(botId);
  }
}
