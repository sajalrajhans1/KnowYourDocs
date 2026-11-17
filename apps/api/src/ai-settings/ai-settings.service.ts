import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  type AiModels,
  type ChatModel,
  isAiError,
  OpenAICompatibleChatModel,
  PROVIDER_PRESETS,
} from '@kb/ai';
import { type AiSettingsResponse, type ByokProviderId, type SaveAiSettingsBody } from '@kb/shared';
import { type AuthContext } from '../auth/auth';
import { AI_MODELS } from '../ai/ai.tokens';
import { ChatModelRegistry } from '../ai/chat-model-registry';
import { AppConfig } from '../config/app-config.service';
import { unwrap } from '../supabase/db';
import { KeyCrypto, lastFour } from './key-crypto';

export type KeySource = 'shared' | 'own';

export interface ResolvedChatModel {
  model: ChatModel;
  keySource: KeySource;
}

interface SettingsRow {
  provider: ByokProviderId;
  model: string;
  api_key_ciphertext: string;
  key_last4: string;
  updated_at: string;
}

/**
 * "Bring your own key". Users may store a key for one of the built-in providers;
 * their chat answers then run on it. Without one they use the operator's shared
 * key, capped per day. Embeddings always use the shared model, because every
 * stored vector must come from the same model for search to work.
 */
@Injectable()
export class AiSettingsService {
  private readonly logger = new Logger(AiSettingsService.name);
  private readonly crypto: KeyCrypto | null;
  private readonly dailyLimit: number | null;

  constructor(
    config: AppConfig,
    private readonly registry: ChatModelRegistry,
    @Inject(AI_MODELS) private readonly ai: AiModels,
  ) {
    const secret = config.get('AI_KEY_ENCRYPTION_SECRET');
    this.crypto = secret ? new KeyCrypto(secret) : null;
    const limit = config.get('SHARED_DAILY_ANSWER_LIMIT');
    this.dailyLimit = limit > 0 ? limit : null;
    if (!this.crypto) {
      this.logger.warn('AI_KEY_ENCRYPTION_SECRET not set: users cannot add their own API keys');
    }
  }

  async get(auth: AuthContext): Promise<AiSettingsResponse> {
    const [row, usedToday] = await Promise.all([this.load(auth), this.sharedAnswersToday(auth)]);
    return {
      byokEnabled: Boolean(this.crypto),
      own: row
        ? {
            provider: row.provider,
            model: row.model,
            keyLast4: row.key_last4,
            updatedAt: row.updated_at,
          }
        : null,
      shared: { model: this.ai.chat.info.id, dailyLimit: this.dailyLimit, usedToday },
    };
  }

  /** Tests the key with a tiny request, then stores it encrypted. */
  async save(auth: AuthContext, body: SaveAiSettingsBody): Promise<AiSettingsResponse> {
    const crypto = this.requireCrypto();
    await this.testKey(body.provider, body.model, body.apiKey);

    unwrap(
      await auth.db
        .from('user_ai_settings')
        .upsert(
          {
            user_id: auth.userId,
            provider: body.provider,
            model: body.model,
            api_key_ciphertext: crypto.encrypt(body.apiKey),
            key_last4: lastFour(body.apiKey),
          },
          { onConflict: 'user_id' },
        )
        .select('user_id')
        .single(),
    );
    return this.get(auth);
  }

  async remove(auth: AuthContext): Promise<AiSettingsResponse> {
    const { error } = await auth.db.from('user_ai_settings').delete().eq('user_id', auth.userId);
    if (error) throw new ServiceUnavailableException('Could not remove your key.');
    return this.get(auth);
  }

  /**
   * The model for this user's next answer: their own key if they've added one,
   * otherwise the shared model they picked, subject to the daily limit.
   */
  async resolveChatModel(auth: AuthContext, requestedModel?: string): Promise<ResolvedChatModel> {
    const row = await this.load(auth);
    if (row && this.crypto) {
      const apiKey = this.crypto.decrypt(row.api_key_ciphertext);
      if (apiKey) return { model: this.build(row.provider, row.model, apiKey), keySource: 'own' };
      // Undecryptable (secret rotated): fall back to the shared key, and say so in logs.
      this.logger.warn(`Stored key for ${auth.userId} can't be decrypted; using the shared key`);
    }

    if (this.dailyLimit !== null) {
      const used = await this.sharedAnswersToday(auth);
      if (used >= this.dailyLimit) {
        throw new HttpException(
          {
            code: 'daily_limit',
            message: `You’ve used today’s ${this.dailyLimit} free answers. Add your own API key in Settings to keep going, or come back tomorrow.`,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    return { model: this.registry.resolve(requestedModel), keySource: 'shared' };
  }

  private requireCrypto(): KeyCrypto {
    if (!this.crypto) {
      throw new ServiceUnavailableException({
        code: 'byok_disabled',
        message: 'Adding your own key isn’t enabled on this server.',
      });
    }
    return this.crypto;
  }

  /** Built-in providers only, with their own base URLs: no user-supplied endpoints (SSRF). */
  private build(provider: ByokProviderId, model: string, apiKey: string): ChatModel {
    const preset = PROVIDER_PRESETS[provider];
    return new OpenAICompatibleChatModel({
      provider,
      baseURL: preset.baseURL!,
      apiKey,
      model,
      headers: {},
      timeoutMs: 60_000,
      maxRetries: 1,
      streamUsage: preset.supportsStreamUsage,
      reasoningEffort: undefined,
      fallbackModels: [],
      selectableModels: [],
    });
  }

  private async testKey(provider: ByokProviderId, model: string, apiKey: string) {
    try {
      await this.build(provider, model, apiKey).complete({
        messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
        maxOutputTokens: 16,
      });
    } catch (error) {
      if (!isAiError(error)) throw error;
      if (error.kind === 'auth') {
        throw new BadRequestException({
          code: 'invalid_key',
          message: `${providerLabel(provider)} rejected this key. Check it and try again.`,
        });
      }
      if (error.kind === 'invalid_request') {
        throw new BadRequestException({
          code: 'invalid_model',
          message: `${providerLabel(provider)} accepted the key but not the model “${model}”. Check the model name.`,
        });
      }
      throw new BadGatewayException({
        code: 'provider_unavailable',
        message: `Couldn’t reach ${providerLabel(provider)} to test the key (${error.kind.replace('_', ' ')}). Try again in a moment.`,
      });
    }
  }

  private async load(auth: AuthContext): Promise<SettingsRow | null> {
    const { data, error } = await auth.db
      .from('user_ai_settings')
      .select('provider, model, api_key_ciphertext, key_last4, updated_at')
      .eq('user_id', auth.userId)
      .maybeSingle();
    if (error) {
      // Before the migration is applied, behave as "no key" rather than breaking chat.
      this.logger.warn(`Couldn't read AI settings: ${error.message}`);
      return null;
    }
    return data as SettingsRow | null;
  }

  private async sharedAnswersToday(auth: AuthContext): Promise<number> {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const since = startOfDay.toISOString();
    // The usage ledger survives deleted chats, so deleting chats can't reset the limit.
    let { count, error } = await auth.db
      .from('ai_usage')
      .select('id', { count: 'exact', head: true })
      .eq('key_source', 'shared')
      .gte('created_at', since);
    if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
      // Ledger migration not applied yet: count the stored answers instead.
      ({ count, error } = await auth.db
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'assistant')
        .eq('key_source', 'shared')
        // Fixed replies (e.g. "add a document first") have no model and aren't AI answers.
        .not('model', 'is', null)
        .gte('created_at', since));
    }
    if (error) {
      this.logger.warn(`Couldn't count today's answers: ${error.message}`);
      return 0;
    }
    return count ?? 0;
  }
}

function providerLabel(id: ByokProviderId): string {
  return (
    {
      openai: 'OpenAI',
      gemini: 'Gemini',
      groq: 'Groq',
      openrouter: 'OpenRouter',
      together: 'Together AI',
    } satisfies Record<ByokProviderId, string>
  )[id];
}
