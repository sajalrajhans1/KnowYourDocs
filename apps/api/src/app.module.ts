import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AiModule } from './ai/ai.module';
import { AiSettingsModule } from './ai-settings/ai-settings.module';
import { AuthGuard } from './auth/auth';
import { UserThrottlerGuard } from './auth/user-throttler.guard';
import { ChatModule } from './chat/chat.module';
import { AllExceptionsFilter } from './common/http-exception.filter';
import { AppConfigModule } from './config/config.module';
import { DocumentsModule } from './documents/documents.module';
import { HealthController } from './health/health.controller';
import { SupabaseModule } from './supabase/supabase.module';
import { UsageController } from './usage/usage.controller';

@Module({
  imports: [
    AppConfigModule,
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    SupabaseModule,
    AiModule,
    DocumentsModule,
    ChatModule,
    AiSettingsModule,
  ],
  controllers: [HealthController, UsageController],
  providers: [
    // Order matters: authenticate first, so rate limits are keyed by user id.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: UserThrottlerGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
