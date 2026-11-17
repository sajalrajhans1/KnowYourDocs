export interface UsageDay {
  day: string;
  model: string;
  messages: number;
  promptTokens: number;
  completionTokens: number;
}

export interface UsageSummary {
  days: number;
  totals: { messages: number; promptTokens: number; completionTokens: number };
  byDay: UsageDay[];
  providers: { chat: string; embedding: string };
}
