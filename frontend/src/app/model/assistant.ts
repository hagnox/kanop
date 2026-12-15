// SPDX-License-Identifier: AGPL-3.0-only
export type AssistantProvider = 'OPENAI_COMPATIBLE' | 'ANTHROPIC' | 'OLLAMA';

export const ASSISTANT_PROVIDERS: readonly AssistantProvider[] = [
  'OPENAI_COMPATIBLE',
  'ANTHROPIC',
  'OLLAMA',
];

/** Backend `AssistantProvider.requiresKey()`: local OpenAI-compatible servers and Ollama often have none. */
export const ASSISTANT_KEY_REQUIRED: ReadonlySet<AssistantProvider> = new Set(['ANTHROPIC']);

/** Shown as the base URL placeholder: where each provider usually answers. */
export const ASSISTANT_BASE_URL_EXAMPLE: Record<AssistantProvider, string> = {
  OPENAI_COMPATIBLE: 'https://api.openai.com/v1',
  ANTHROPIC: 'https://api.anthropic.com',
  OLLAMA: 'http://localhost:11434',
};

export type AssistantUsageUnit = 'REQUESTS' | 'TOKENS';
export const ASSISTANT_USAGE_UNITS: readonly AssistantUsageUnit[] = ['REQUESTS', 'TOKENS'];

export type AssistantUsagePeriod = 'DAY' | 'WEEK' | 'MONTH';
export const ASSISTANT_USAGE_PERIODS: readonly AssistantUsagePeriod[] = ['DAY', 'WEEK', 'MONTH'];

/** Backend `AssistantSettings` column sizes. */
export const ASSISTANT_LIMITS = { baseUrl: 500, model: 200, apiKey: 1000 } as const;

/** Given for one origin (scheme://host[:port]); another origin needs a new consent. */
export interface AssistantConsent {
  origin: string;
  givenAt: string;
  givenBy: string | null;
}

/** `used` counts the unit since `periodStart` and starts again from 0 at `resetsAt`. */
export interface AssistantUsage {
  used: number;
  periodStart: string;
  resetsAt: string;
}

/**
 * `GET /api/v1/admin/assistant-settings`. The key never comes back, only whether one is stored.
 * provider null = never configured; allowedProjectIds empty = every project; usageCap null = no cap.
 */
export interface AssistantSettings {
  provider: AssistantProvider | null;
  baseUrl: string | null;
  model: string | null;
  apiKeyStored: boolean;
  enabled: boolean;
  consent: AssistantConsent | null;
  allowedProjectIds: number[];
  usageCap: number | null;
  usageUnit: AssistantUsageUnit;
  usagePeriod: AssistantUsagePeriod;
  usage: AssistantUsage;
}

/** `PUT`: every setting at once; apiKey null keeps the stored key, consent true records it for the base URL's origin. */
export interface AssistantSettingsRequest {
  provider: AssistantProvider;
  baseUrl: string;
  model: string;
  apiKey: string | null;
  enabled: boolean;
  consent: boolean;
  allowedProjectIds: number[];
  usageCap: number | null;
  usageUnit: AssistantUsageUnit;
  usagePeriod: AssistantUsagePeriod;
}

export type AssistantConnectionOutcome =
  | 'OK'
  | 'UNREACHABLE'
  | 'TIMEOUT'
  | 'TLS_FAILED'
  | 'INVALID_ANSWER'
  | 'REDIRECTED'
  | 'AUTH_REFUSED'
  | 'NOT_FOUND'
  | 'MODEL_NOT_OFFERED'
  | 'CLIENT_ERROR'
  | 'SERVER_ERROR';

/** `POST .../test`: classified, the provider's answer body is never relayed. */
export interface AssistantConnectionResult {
  ok: boolean;
  outcome: AssistantConnectionOutcome;
  providerStatus: number | null;
  providerCode: string | null;
}

/**
 * scheme://host[:port] of a base URL, default port left out, as the backend binds the consent
 * (`AssistantProviderClient.origin`); null when it is not an http(s) URL.
 */
export function assistantOrigin(baseUrl: string | null | undefined): string | null {
  return parseBaseUrl(baseUrl)?.origin ?? null;
}

/** Host name of an http(s) base URL, or null; the server keeps the stored key while it is unchanged. */
export function assistantHost(baseUrl: string | null | undefined): string | null {
  return parseBaseUrl(baseUrl)?.hostname ?? null;
}

function parseBaseUrl(baseUrl: string | null | undefined): URL | null {
  if (!baseUrl) {
    return null;
  }
  try {
    const url = new URL(baseUrl.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

/** `GET /api/v1/assistant/status`: projectAllowed is null without a project or when the assistant is off. */
export interface AssistantStatus {
  enabled: boolean;
  projectAllowed: boolean | null;
  capReached: boolean;
  resetsAt: string | null;
}

export type AssistantRole = 'USER' | 'ASSISTANT' | 'TOOL';

/** A write waits PENDING; RUNNING while it runs after the user confirmed it. */
export type AssistantConfirmation = 'PENDING' | 'RUNNING' | 'CONFIRMED' | 'CANCELLED';

export interface AssistantConversationSummary {
  id: number;
  title: string;
  projectId: number | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * A stored message. TOOL messages carry the tool, its result (content, null when the user can no
 * longer read the project) and, for a write, the arguments it runs with, the item before (JSON
 * text) and the confirmation state.
 */
export interface AssistantMessage {
  id: number;
  role: AssistantRole;
  content: string | null;
  toolName: string | null;
  toolError: boolean;
  arguments: Record<string, unknown> | null;
  before: string | null;
  confirmation: AssistantConfirmation | null;
  createdAt: string;
}

export interface AssistantConversation {
  id: number;
  title: string;
  projectId: number | null;
  sprintId: number | null;
  createdAt: string;
  updatedAt: string;
  messages: AssistantMessage[];
}

/** Body of a message: the page context goes with every one. */
export interface AssistantMessageRequest {
  content: string;
  projectId: number | null;
  sprintId: number | null;
}

/** Backend `AssistantMessageRequest.content` size. */
export const ASSISTANT_MESSAGE_MAX = 4000;

/** Server-sent events of a turn (`AssistantConversationService`). */
export type AssistantEvent =
  | { type: 'conversation'; id: number; title: string }
  | { type: 'running'; toolName: string; arguments: Record<string, unknown> }
  | { type: 'message'; id: number; content: string }
  | {
      type: 'tool';
      id: number;
      toolName: string;
      error: boolean;
      confirmation: AssistantConfirmation | null;
      content: string | null;
    }
  | {
      type: 'confirmation';
      id: number;
      toolName: string;
      arguments: Record<string, unknown>;
      before: string | null;
    }
  | { type: 'error'; code: string; message: string; resetsAt?: string | null }
  | { type: 'done'; conversationId: number; waiting: boolean };
