import { Module } from '@nestjs/common';
import { BotsModule } from '../bots/bots.module.js';
import { ChatModule } from '../chat/chat.module.js';
import { InboxModule } from '../inbox/inbox.module.js';
import { LimitsModule } from '../limits/limits.module.js';
import { UsageModule } from '../usage/usage.module.js';
import { CallTokens } from './call-tokens.js';
import { VoiceController } from './voice.controller.js';

@Module({
  imports: [BotsModule, ChatModule, UsageModule, LimitsModule, InboxModule],
  controllers: [VoiceController],
  providers: [CallTokens],
})
export class VoiceModule {}
