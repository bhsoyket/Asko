import type { Usage } from '@asko/shared';
import { Controller, Get } from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user.js';
import { UsageService } from './usage.service.js';

@Controller('usage')
export class UsageController {
  constructor(private readonly usage: UsageService) {}

  @Get()
  get(@CurrentUserId() userId: string): Promise<Usage> {
    return this.usage.get(userId);
  }
}
