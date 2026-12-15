// SPDX-License-Identifier: AGPL-3.0-only
// Types of the `kanop` object passed to Kanop scripts (second argument of the default export).
// Copy this file next to your scripts for editor completion; it is not loaded at run time.

export type JsonValue =
  null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export interface HttpRequest {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD";
  url: string;
  headers?: Record<string, string>;
  body?: string | JsonValue;
  // Kanop adds `<header>: <scheme> <value of the secret>`, only for a host the secret is bound to in
  // kanop-scripting.json; the script never sees the value.
  auth?: { secret: string; scheme?: string; header?: string };
}

export interface HttpResponse {
  status: number;
  headers: Record<string, string>;
  body: string | JsonValue;
}

export interface Kanop {
  projects: { get(projectKey: string): JsonValue };
  stories: {
    get(projectKey: string, id: number): JsonValue;
    update(
      projectKey: string,
      id: number,
      fields: Record<string, JsonValue>,
    ): JsonValue;
    setState(
      projectKey: string,
      id: number,
      state: "SUGGESTED" | "ACCEPTED" | "IN_PROGRESS" | "DONE",
    ): JsonValue;
  };
  tasks: {
    get(projectKey: string, id: number): JsonValue;
    update(
      projectKey: string,
      id: number,
      fields: Record<string, JsonValue>,
    ): JsonValue;
    setState(
      projectKey: string,
      id: number,
      state: "TODO" | "IN_PROGRESS" | "DONE",
    ): JsonValue;
  };
  features: {
    get(projectKey: string, id: number): JsonValue;
    list(projectKey: string): JsonValue;
    update(
      projectKey: string,
      id: number,
      fields: Record<string, JsonValue>,
    ): JsonValue;
  };
  comments: {
    add(
      projectKey: string,
      targetType: "STORY" | "TASK" | "FEATURE",
      targetId: number,
      body: string,
    ): JsonValue;
  };
  log: { info(message: string): void; warn(message: string): void };
  http: { request(request: HttpRequest): HttpResponse };
  now(): string;
}

// Input of a hook script.
export interface HookInput {
  event: string;
  projectId: number;
  projectKey: string;
  actor: string | null;
  from?: string;
  to?: string;
  [entity: string]: JsonValue | undefined;
}

// A sync hook returns { reject: "message" } to refuse the change.
export type HookResult = void | null | { reject?: string | false };

// Input of an endpoint script (endpoints/<name>.json). A GET run is read-only: kanop.* writes throw.
export interface EndpointInput {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  params: Record<string, string>;
  query: Record<string, string>;
  headers: Record<string, string>;
  body: JsonValue;
  caller: string | null;
}

// status 200-499; only location, cache-control, etag, x-request-id and retry-after headers are kept.
export type EndpointResult = void | null | { status: number; headers?: Record<string, string>; body?: JsonValue };

// Input of a schedule script (schedules/<name>.json). trigger is "cron" or "manual".
export interface ScheduleInput {
  trigger: "cron" | "manual";
  schedule: string;
  firedAt: string;
}

// Input of a mapping script (mappings/<name>.json). Mapping scripts run without a Kanop user and
// cannot write: they read the desired state (kanop.http) and return it.
export type MappingInput =
  | { trigger: "schedule" }
  | {
      trigger: "login";
      provider: string;
      user: { username: string; email: string };
      claims: { [name: string]: JsonValue };
    };

// An entry keyed by email is ignored: e-mail addresses are not verified, use username or issuer + subject.
export type MappingUser = { username: string } | { email: string } | { issuer: string; subject: string };

export type ProjectRole = "PRODUCT_OWNER" | "SCRUM_MASTER" | "TEAM_MEMBER" | "STAKEHOLDER";

// Desired memberships managed by the mapping. A login run may only return the logged-in user.
export interface MappingResult {
  memberships: { user: MappingUser; projectKey: string; roles: ProjectRole[] }[];
}
