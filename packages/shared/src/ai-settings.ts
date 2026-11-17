import { z } from 'zod';

/**
 * Providers a user may bring their own key for. Deliberately a fixed list with
 * the API's own base URLs: accepting arbitrary endpoints would let anyone make
 * the server call internal addresses (SSRF). Ollama/custom stay operator-only.
 */
export const BYOK_PROVIDERS = [
  {
    id: 'openai',
    label: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyHint: 'sk-…',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    defaultModel: 'gemini-3.5-flash-lite',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'AIza…',
  },
  {
    id: 'groq',
    label: 'Groq',
    defaultModel: 'llama-3.3-70b-versatile',
    keyUrl: 'https://console.groq.com/keys',
    keyHint: 'gsk_…',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    defaultModel: 'openai/gpt-4o-mini',
    keyUrl: 'https://openrouter.ai/keys',
    keyHint: 'sk-or-…',
  },
  {
    id: 'together',
    label: 'Together AI',
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    keyUrl: 'https://api.together.ai/settings/api-keys',
    keyHint: '',
  },
] as const;

export type ByokProviderId = (typeof BYOK_PROVIDERS)[number]['id'];
export const BYOK_PROVIDER_IDS = BYOK_PROVIDERS.map((p) => p.id) as [
  ByokProviderId,
  ...ByokProviderId[],
];

export const saveAiSettingsSchema = z.object({
  provider: z.enum(BYOK_PROVIDER_IDS),
  model: z
    .string()
    .trim()
    .min(1, 'Model is required')
    .max(120)
    .regex(/^[\w.\-/:@]+$/, 'That doesn’t look like a model name'),
  apiKey: z.string().trim().min(8, 'That key looks too short').max(400),
});
export type SaveAiSettingsInput = z.input<typeof saveAiSettingsSchema>;
export type SaveAiSettingsBody = z.output<typeof saveAiSettingsSchema>;

/** `GET /api/ai-settings`. The key itself is never returned, only its last 4 characters. */
export interface AiSettingsResponse {
  /** False when the server has no encryption secret configured. */
  byokEnabled: boolean;
  own: {
    provider: ByokProviderId;
    model: string;
    keyLast4: string;
    updatedAt: string;
  } | null;
  shared: {
    model: string;
    /** Answers per day on the shared key; null = unlimited. */
    dailyLimit: number | null;
    usedToday: number;
  };
}
