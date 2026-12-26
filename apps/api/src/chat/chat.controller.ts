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
  Headers,
  Ip,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../auth/auth.guard.js';
import { BotsService } from '../bots/bots.service.js';
import { DemoBots } from '../bots/demo-bots.js';
import { SiteGuard } from '../bots/site-guard.js';
import { normalizeImage } from '../images/normalize-image.js';
import { IngestionError } from '../ingestion/ingestion-error.js';
import { VisitorLimiter } from '../limits/visitor-limiter.js';
import { UsageService } from '../usage/usage.service.js';
import { ChatService } from './chat.service.js';

const MAX_IMAGE_SIZE = 1024;

@Public()
@Controller('chat-stream')
export class ChatController {
  constructor(
    private readonly bots: BotsService,
    private readonly demos: DemoBots,
    private readonly chat: ChatService,
    private readonly visitors: VisitorLimiter,
    private readonly usage: UsageService,
    private readonly sites: SiteGuard,
  ) {}

  @Post()
  async stream(
    @Body({ schema: chatRequestSchema }) request: ChatRequest,
    @Ip() ip: string,
    @Headers('origin') origin: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    // Before the headers go out, so a refusal still has a normal status.
    const bot = this.demos.withPreview(
      await this.bots.get(request.botId),
      request.preview,
    );
    await this.sites.check(bot, origin);
    this.visitors.check(ip, bot.id);
    const image = request.image && (await readImage(request.image));
    const giveBack = await this.usage.take(bot.id, 'messages');
    await this.sites.countMessage(bot.id, origin);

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
            freeWhenFailed(
              this.chat.answer(
                bot,
                request,
                image || undefined,
                abort.signal,
                origin,
              ),
              giveBack,
            ),
          ),
        ),
        res,
      );
    } catch (error) {
      if (!abort.signal.aborted) throw error;
    }
  }
}

/** A question that got no answer does not count. */
async function* freeWhenFailed(
  events: AsyncIterable<ChatEvent>,
  giveBack: () => Promise<void>,
) {
  let answered = false;
  for await (const event of events) {
    if (event.type === 'token') answered = true;
    if (event.type === 'error' && !answered) await giveBack();
    yield event;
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
