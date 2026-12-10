import {
  botIdSchema,
  type CreateTextSource,
  createTextSourceSchema,
  type Source,
} from '@asko/shared';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  UploadedFile as FormFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import { SourcesService, type UploadedFile } from './sources.service.js';

const sourceIdSchema = z.uuid();

/** Uploads answer 202: the file is accepted, and `status` tells when it is ready. */
@Controller('bots/:botId/sources')
export class SourcesController {
  constructor(private readonly service: SourcesService) {}

  @Get()
  list(
    @Param('botId', { schema: botIdSchema }) botId: string,
  ): Promise<Source[]> {
    return this.service.list(botId);
  }

  @Post('files')
  @HttpCode(202)
  @UseInterceptors(FileInterceptor('file'))
  upload(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @FormFile() file: UploadedFile | undefined,
  ): Promise<Source> {
    return this.service.create(botId, required(file));
  }

  @Post('text')
  @HttpCode(202)
  addText(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Body({ schema: createTextSourceSchema }) body: CreateTextSource,
  ): Promise<Source> {
    return this.service.createFromText(botId, body);
  }

  @Put(':sourceId/file')
  @HttpCode(202)
  @UseInterceptors(FileInterceptor('file'))
  replace(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Param('sourceId', { schema: sourceIdSchema }) sourceId: string,
    @FormFile() file: UploadedFile | undefined,
  ): Promise<Source> {
    return this.service.replace(botId, sourceId, required(file));
  }

  @Delete(':sourceId')
  @HttpCode(204)
  remove(
    @Param('botId', { schema: botIdSchema }) botId: string,
    @Param('sourceId', { schema: sourceIdSchema }) sourceId: string,
  ): Promise<void> {
    return this.service.remove(botId, sourceId);
  }
}

function required(file: UploadedFile | undefined): UploadedFile {
  if (!file)
    throw new BadRequestException('Send the file in the "file" field.');
  return file;
}
