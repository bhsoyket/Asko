import {
  type TranscribeRequest,
  transcribeRequestSchema,
  type transcribeResponseSchema,
} from '@asko/shared';
import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpException,
  HttpStatus,
  Ip,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { fileTypeFromBuffer } from 'file-type';
import type { z } from 'zod';
import { AiService } from '../ai/ai.service.js';
import { RateLimitError } from '../ai/retry.js';
import { Public } from '../auth/auth.guard.js';
import { BotsService } from '../bots/bots.service.js';
import { VisitorLimiter } from '../limits/visitor-limiter.js';
import { UsageService } from '../usage/usage.service.js';

/** What browsers record, with the names that Gemini knows them by. */
const AUDIO_TYPES: Readonly<Record<string, string>> = {
  webm: 'audio/webm',
  mkv: 'audio/webm',
  mp4: 'audio/m4a',
  m4a: 'audio/m4a',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
};

/** Turns speech into text for the message box. The recording is not stored. */
@Public()
@Controller('transcribe')
export class TranscribeController {
  constructor(
    private readonly bots: BotsService,
    private readonly ai: AiService,
    private readonly visitors: VisitorLimiter,
    private readonly usage: UsageService,
  ) {}

  @Post()
  @HttpCode(200)
  async transcribe(
    @Body({ schema: transcribeRequestSchema }) request: TranscribeRequest,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<z.infer<typeof transcribeResponseSchema>> {
    await this.bots.get(request.botId);
    this.visitors.check(ip, request.botId);
    const audio = Buffer.from(request.audio, 'base64');
    const type = AUDIO_TYPES[(await fileTypeFromBuffer(audio))?.ext ?? ''];
    if (!type) throw new BadRequestException('This is not a voice recording.');

    const giveBack = await this.usage.take(request.botId, 'messages');
    const abort = new AbortController();
    res.on('close', () => abort.abort());
    try {
      return {
        text: await this.ai.transcribeSpeech(audio, type, abort.signal),
      };
    } catch (error) {
      if (!abort.signal.aborted) await giveBack();
      if (!(error instanceof RateLimitError)) throw error;
      throw new HttpException(
        'The AI is busy right now. Please try again later.',
        HttpStatus.SERVICE_UNAVAILABLE,
        { cause: error },
      );
    }
  }
}
