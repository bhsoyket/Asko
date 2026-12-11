import { botIdSchema } from '@asko/shared';
import {
  BadRequestException,
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  NotFoundException,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { ENV, type Env } from '../config/env.js';
import { AuthService } from './auth.service.js';
import { readSessionToken, setSessionCookie } from './session-cookie.js';

const PUBLIC = 'asko:public';

/** Opens a route to everyone. Everything else needs a login. */
export const Public = () => SetMetadata(PUBLIC, true);

declare module 'express' {
  interface Request {
    /** Set by AuthGuard on every route that is not public. */
    userId?: string;
  }
}

/**
 * Runs before every route, so a new one is closed until someone opens it. A route
 * with `:botId` also needs the bot to belong to the user who is logged in.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
      PUBLIC,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) return true;

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const token = readSessionToken(req);
    const session = token && (await this.auth.findSession(token));
    if (!session) throw new UnauthorizedException('Please log in.');
    if (session.renewed) {
      setSessionCookie(http.getResponse<Response>(), this.env, session.renewed);
    }
    req.userId = session.user.id;

    const { botId } = req.params;
    if (botId !== undefined) {
      const id = botIdSchema.safeParse(botId);
      if (!id.success) throw new BadRequestException('Invalid bot id');
      // Not "forbidden", which would tell that the bot exists.
      if (!(await this.auth.ownsBot(session.user.id, id.data))) {
        throw new NotFoundException('Bot not found');
      }
    }
    return true;
  }
}
