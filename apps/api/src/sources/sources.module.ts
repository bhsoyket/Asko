import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { BotsModule } from '../bots/bots.module.js';
import { ENV, type Env } from '../config/env.js';
import { CrawlerService } from '../crawler/crawler.service.js';
import { ImagesController } from '../images/images.controller.js';
import { IngestionService } from '../ingestion/ingestion.service.js';
import { StorageModule } from '../storage/storage.module.js';
import { UsageModule } from '../usage/usage.module.js';
import { SourcesController } from './sources.controller.js';
import { SourcesService } from './sources.service.js';

@Module({
  imports: [
    BotsModule,
    StorageModule,
    UsageModule,
    MulterModule.registerAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
        // The default, latin1, garbles Bangla file names.
        defParamCharset: 'utf8',
      }),
    }),
  ],
  controllers: [SourcesController, ImagesController],
  providers: [SourcesService, IngestionService, CrawlerService],
})
export class SourcesModule {}
