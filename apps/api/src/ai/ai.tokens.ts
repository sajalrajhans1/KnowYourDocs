/**
 * DI tokens. Services inject the *interfaces* (`ChatModel`, `EmbeddingModel`) via
 * these tokens and never learn which provider is behind them.
 */
export const AI_MODELS = Symbol('AI_MODELS');
export const CHAT_MODEL = Symbol('CHAT_MODEL');
export const EMBEDDING_MODEL = Symbol('EMBEDDING_MODEL');
