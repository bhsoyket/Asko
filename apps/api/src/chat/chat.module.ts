import { Module } from '@nestjs/common';
import { BotsModule } from '../bots/bots.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { TranscribeController } from './transcribe.controller.js';
import { RetrievalService } from './retrieval.service.js';

@Module({
  imports: [BotsModule],
  controllers: [ChatController, TranscribeController],
  providers: [ChatService, RetrievalService],
})
export class ChatModule {}
