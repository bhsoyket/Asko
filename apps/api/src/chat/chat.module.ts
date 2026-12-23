import { Module } from '@nestjs/common';
import { BotsModule } from '../bots/bots.module.js';
import { VisitorLimiter } from '../limits/visitor-limiter.js';
import { UsageModule } from '../usage/usage.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { TranscribeController } from './transcribe.controller.js';
import { RetrievalService } from './retrieval.service.js';

@Module({
  imports: [BotsModule, UsageModule],
  controllers: [ChatController, TranscribeController],
  providers: [ChatService, RetrievalService, VisitorLimiter],
  // Calls search the same way, and count against the same visitor limits.
  exports: [RetrievalService, VisitorLimiter],
})
export class ChatModule {}
