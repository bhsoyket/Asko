import { Module } from '@nestjs/common';
import { AiModule } from './ai/ai.module.js';
import { AuthModule } from './auth/auth.module.js';
import { BotsModule } from './bots/bots.module.js';
import { ChatModule } from './chat/chat.module.js';
import { ConfigModule } from './config/config.module.js';
import { DbModule } from './db/db.module.js';
import { HealthController } from './health/health.controller.js';
import { SourcesModule } from './sources/sources.module.js';
import { VoiceModule } from './voice/voice.module.js';
import { WidgetController } from './widget/widget.controller.js';

@Module({
  imports: [
    ConfigModule,
    DbModule,
    AiModule,
    AuthModule,
    BotsModule,
    SourcesModule,
    ChatModule,
    VoiceModule,
  ],
  controllers: [HealthController, WidgetController],
})
export class AppModule {}
