import { Module } from '@nestjs/common';
import { BotsModule } from '../bots/bots.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { RetrievalService } from './retrieval.service.js';

@Module({
  imports: [BotsModule],
  controllers: [ChatController],
  providers: [ChatService, RetrievalService],
})
export class ChatModule {}
