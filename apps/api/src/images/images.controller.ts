import { botIdSchema } from '@asko/shared';
import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  StreamableFile,
} from '@nestjs/common';
import { z } from 'zod';
import { Public } from '../auth/auth.guard.js';
import { StorageService } from '../storage/storage.service.js';
import { imageStorageKey } from './image-url.js';
import { IMAGE_MIME_TYPE } from './normalize-image.js';

const imageIdSchema = z.uuid();

/** Public: answers on customers' sites show these images. */
@Public()
@Controller('images')
export class ImagesController {
  constructor(private readonly storage: StorageService) {}

  @Get(':botId/:imageId')
  // Not longer, so a deleted image does not stay in browsers for months.
  @Header('Cache-Control', 'public, max-age=86400')
  @Header('X-Content-Type-Options', 'nosniff')
  async get(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Param('imageId', { schema: imageIdSchema }) imageId: string,
  ): Promise<StreamableFile> {
    const data = await this.storage.find(
      botId,
      imageStorageKey(botId, imageId),
    );
    if (!data) throw new NotFoundException('Image not found');
    return new StreamableFile(data, { type: IMAGE_MIME_TYPE });
  }
}
