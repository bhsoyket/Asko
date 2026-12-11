import type { HealthResponse } from '@asko/shared';
import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/auth.guard.js';

@Public()
@Controller('health')
export class HealthController {
  @Get()
  check(): HealthResponse {
    return { status: 'ok' };
  }
}
