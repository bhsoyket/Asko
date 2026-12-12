import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { BotsController } from './bots.controller.js';
import { SiteGuard } from './site-guard.js';
import { BotsService } from './bots.service.js';

@Module({
  imports: [StorageModule],
  controllers: [BotsController],
  providers: [BotsService, SiteGuard],
  exports: [BotsService, SiteGuard],
})
export class BotsModule {}
