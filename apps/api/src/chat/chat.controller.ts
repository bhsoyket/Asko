import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  type ChatEvent,
  type ChatRequest,
  chatRequestSchema,
} from '@asko/shared';
import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../auth/auth.guard.js';
import { BotsService } from '../bots/bots.service.js';
import { normalizeImage } from '../images/normalize-image.js';
import { IngestionError } from '../ingestion/ingestion-error.js';
import { ChatService } from './chat.service.js';

const MAX_IMAGE_SIZE = 1024;

@Public()
@Controller('chat-stream')
export class ChatController {
  constructor(
    private readonly bots: BotsService,
    private readonly chat: ChatService,
  ) {}

  @Post()
  async stream(
    @Body({ schema: chatRequestSchema }) request: ChatRequest,
    @Res() res: Response,
  ): Promise<void> {
    // Before the headers go out, so these are still a normal 404 and 400.
    const bot = await this.bots.get(request.botId);
    const image = request.image && (await readImage(request.image));

    const abort = new AbortController();
    // A visitor who closes the chat should not keep Gemini writing.
    res.on('close', () => abort.abort());
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      // Stops nginx from collecting the answer before passing it on.
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    try {
      await pipeline(
        Readable.from(
          encode(
            this.chat.answer(bot, request, image || undefined, abort.signal),
          ),
        ),
        res,
      );
    } catch (error) {
      if (!abort.signal.aborted) throw error;
    }
  }
}

async function readImage(base64: string): Promise<Buffer> {
  try {
    return await normalizeImage(Buffer.from(base64, 'base64'), MAX_IMAGE_SIZE);
  } catch (error) {
    if (error instanceof IngestionError) {
      throw new BadRequestException(error.message);
    }
    throw error;
  }
}

async function* encode(events: AsyncIterable<ChatEvent>) {
  for await (const event of events) {
    yield `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
  }
}
