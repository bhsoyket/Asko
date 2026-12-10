import { Module } from '@nestjs/common';
import { BotsModule } from './bots/bots.module.js';
import { ConfigModule } from './config/config.module.js';
import { DbModule } from './db/db.module.js';
import { HealthController } from './health/health.controller.js';
import { SourcesModule } from './sources/sources.module.js';

@Module({
  imports: [ConfigModule, DbModule, BotsModule, SourcesModule],
  controllers: [HealthController],
})
export class AppModule {}
