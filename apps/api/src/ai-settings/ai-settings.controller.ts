import { Body, Controller, Delete, Get, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { saveAiSettingsSchema, type SaveAiSettingsBody } from '@kb/shared';
import { Auth, type AuthContext } from '../auth/auth';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AiSettingsService } from './ai-settings.service';

/** The signed-in user's AI provider settings ("bring your own key"). */
@Controller('ai-settings')
export class AiSettingsController {
  constructor(private readonly settings: AiSettingsService) {}

  @Get()
  get(@Auth() auth: AuthContext) {
    return this.settings.get(auth);
  }

  /** Each save makes a test call to the provider, so it's rate limited tightly. */
  @Put()
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  save(
    @Auth() auth: AuthContext,
    @Body(new ZodValidationPipe(saveAiSettingsSchema)) body: SaveAiSettingsBody,
  ) {
    return this.settings.save(auth, body);
  }

  @Delete()
  remove(@Auth() auth: AuthContext) {
    return this.settings.remove(auth);
  }
}
