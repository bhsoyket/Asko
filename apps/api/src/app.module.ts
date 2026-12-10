import { Module } from '@nestjs/common';
import { BotsModule } from './bots/bots.module.js';
import { ConfigModule } from './config/config.module.js';
import { DbModule } from './db/db.module.js';
import { HealthController } from './health/health.controller.js';

@Module({
  imports: [ConfigModule, DbModule, BotsModule],
  controllers: [HealthController],
})
export class AppModule {}
