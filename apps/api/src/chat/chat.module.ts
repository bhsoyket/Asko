import { Module } from '@nestjs/common';
import { BotsModule } from '../bots/bots.module.js';
import { InboxModule } from '../inbox/inbox.module.js';
import { LimitsModule } from '../limits/limits.module.js';
import { UsageModule } from '../usage/usage.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { TranscribeController } from './transcribe.controller.js';
import { RetrievalService } from './retrieval.service.js';

@Module({
  imports: [BotsModule, UsageModule, LimitsModule, InboxModule],
  controllers: [ChatController, TranscribeController],
  providers: [ChatService, RetrievalService],
  // Calls search the same way.
  exports: [RetrievalService],
})
export class ChatModule {}
