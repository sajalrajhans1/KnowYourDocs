import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type AppEnv } from './env';

/** Typed accessor so the rest of the app never reads `process.env` directly. */
@Injectable()
export class AppConfig {
  constructor(private readonly config: ConfigService<AppEnv, true>) {}

  get<K extends keyof AppEnv>(key: K): AppEnv[K] {
    return this.config.get(key, { infer: true });
  }
}
