import {
  type ForgotPassword,
  forgotPasswordSchema,
  type Login,
  loginSchema,
  type ResetPassword,
  resetPasswordSchema,
  type Session,
  type SignUp,
  signUpSchema,
  type User,
  type VerifyEmail,
  verifyEmailSchema,
} from '@asko/shared';
import {
  BadGatewayException,
  BadRequestException,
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
import { AccountEmails } from './account-emails.js';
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

  /** For one address each, so that nobody's inbox can be filled. */
  private readonly emails = new AttemptLimiter(5, 60, 'emails');
  private readonly emailsByIp = new AttemptLimiter(20, 60, 'emails');

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly auth: AuthService,
    private readonly accountEmails: AccountEmails,
  ) {}

  @Get('session')
  @Header('Cache-Control', 'no-store')
  async session(@Req() req: Request): Promise<Session> {
    const token = readSessionToken(req);
    const session = token && (await this.auth.findSession(token));
    return { user: session ? this.forDashboard(session.user) : null };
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
    if (this.env.REQUIRE_EMAIL_VERIFICATION) {
      // The dashboard has a button to send it again.
      this.accountEmails.inBackground(
        this.accountEmails.sendVerification(user),
      );
    }
    return this.start(user, res);
  }

  @Post('verify-email')
  @HttpCode(204)
  async verifyEmail(
    @Body({ schema: verifyEmailSchema }) { token }: VerifyEmail,
  ): Promise<void> {
    if (!(await this.auth.verifyEmail(token))) {
      throw new BadRequestException(
        'This link is too old or was used already. Log in to get a new one.',
      );
    }
  }

  @Post('resend-verification')
  @HttpCode(204)
  async resendVerification(
    @Req() req: Request,
    @Ip() ip: string,
  ): Promise<void> {
    const token = readSessionToken(req);
    const session = token && (await this.auth.findSession(token));
    if (!session) throw new UnauthorizedException('Please log in.');
    const { user } = session;
    if (user.emailVerified || !this.env.REQUIRE_EMAIL_VERIFICATION) return;
    this.countEmail(ip, user.email);
    try {
      await this.accountEmails.sendVerification(user);
    } catch (cause) {
      throw new BadGatewayException('The email could not be sent.', { cause });
    }
  }

  /** The answer is always the same, so it does not tell who has an account. */
  @Post('forgot-password')
  @HttpCode(204)
  forgotPassword(
    @Body({ schema: forgotPasswordSchema }) { email }: ForgotPassword,
    @Ip() ip: string,
  ): void {
    this.countEmail(ip, email);
    this.accountEmails.inBackground(this.accountEmails.sendReset(email));
  }

  @Post('reset-password')
  @HttpCode(200)
  async resetPassword(
    @Body({ schema: resetPasswordSchema }) { token, password }: ResetPassword,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Session> {
    const user = await this.auth.resetPassword(token, password);
    if (!user) {
      throw new BadRequestException(
        'This link is too old or was used already. Ask for a new one.',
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

  private countEmail(ip: string, email: string): void {
    this.emailsByIp.check(ipKey(ip));
    this.emails.check(email);
  }

  private async start(user: User, res: Response): Promise<Session> {
    setSessionCookie(res, this.env, await this.auth.startSession(user.id));
    return { user: this.forDashboard(user) };
  }

  /**
   * Without REQUIRE_EMAIL_VERIFICATION nothing waits for the email, so the dashboard
   * does not ask for it.
   */
  private forDashboard(user: User): User {
    return this.env.REQUIRE_EMAIL_VERIFICATION
      ? user
      : { ...user, emailVerified: true };
  }
}
