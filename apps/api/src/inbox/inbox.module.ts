import { Module } from '@nestjs/common';
import { BotsModule } from '../bots/bots.module.js';
import { LimitsModule } from '../limits/limits.module.js';
import { MailService } from '../mail/mail.service.js';
import { ConversationsService } from './conversations.service.js';
import { InboxController } from './inbox.controller.js';
import { LeadsService } from './leads.service.js';
import { OwnerApi } from './owner-api.js';
import { ToolsService } from './tools.service.js';
import { VisitorController } from './visitor.controller.js';

@Module({
  imports: [BotsModule, LimitsModule],
  controllers: [InboxController, VisitorController],
  providers: [
    ConversationsService,
    LeadsService,
    OwnerApi,
    ToolsService,
    MailService,
  ],
  exports: [ConversationsService, ToolsService],
})
export class InboxModule {}
