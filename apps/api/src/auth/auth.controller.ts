import {
  type Login,
  loginSchema,
  type Session,
  type SignUp,
  signUpSchema,
  type User,
} from '@asko/shared';
import {
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Ip,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ENV, type Env } from '../config/env.js';
import { AttemptLimiter } from '../limits/attempt-limiter.js';
import { ipKey } from '../limits/ip-key.js';
import { Public } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import {
  clearSessionCookie,
  readSessionToken,
  setSessionCookie,
} from './session-cookie.js';

@Public()
@Controller('auth')
export class AuthController {
  private readonly signUps = new AttemptLimiter(10, 60);
  /** For one account, against guessing its password. */
  private readonly logins = new AttemptLimiter(10, 15);
  /** For one address, against trying one password on many accounts. */
  private readonly loginsByIp = new AttemptLimiter(50, 15);

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly auth: AuthService,
  ) {}

  @Get('session')
  @Header('Cache-Control', 'no-store')
  async session(@Req() req: Request): Promise<Session> {
    const token = readSessionToken(req);
    const session = token && (await this.auth.findSession(token));
    return { user: session ? session.user : null };
  }

  @Post('signup')
  async signUp(
    @Body({ schema: signUpSchema }) { email, password }: SignUp,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Session> {
    this.signUps.check(ipKey(ip));
    const user = await this.auth.signUp(email, password);
    if (!user) {
      throw new ConflictException(
        'There is already an account with this email. Log in instead.',
      );
    }
    return this.start(user, res);
  }

  @Post('login')
  @HttpCode(200)
  async logIn(
    @Body({ schema: loginSchema }) { email, password }: Login,
    @Ip() ip: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Session> {
    const address = ipKey(ip);
    const account = `${address} ${email}`;
    this.loginsByIp.check(address);
    this.logins.check(account);
    const user = await this.auth.logIn(email, password);
    if (!user) {
      throw new UnauthorizedException('The email or the password is wrong.');
    }
    this.logins.clear(account);
    return this.start(user, res);
  }

  @Post('logout')
  @HttpCode(204)
  async logOut(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const token = readSessionToken(req);
    if (token) await this.auth.endSession(token);
    clearSessionCookie(res, this.env);
  }

  private async start(user: User, res: Response): Promise<Session> {
    setSessionCookie(res, this.env, await this.auth.startSession(user.id));
    return { user };
  }
}
