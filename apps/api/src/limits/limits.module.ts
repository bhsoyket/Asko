import { Module } from '@nestjs/common';
import { VisitorLimiter } from './visitor-limiter.js';

/** One set of limits for everything a visitor of a shop can send. */
@Module({ providers: [VisitorLimiter], exports: [VisitorLimiter] })
export class LimitsModule {}
