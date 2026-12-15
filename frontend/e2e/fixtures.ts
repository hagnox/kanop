// SPDX-License-Identifier: AGPL-3.0-only
import { randomBytes } from 'node:crypto';
import {
  APIRequestContext,
  APIResponse,
  Locator,
  Page,
  expect,
  test as base,
  request as playwrightRequest,
} from '@playwright/test';
import { dayOf } from './time-zone';

export type Json = Record<string, unknown>;

export interface FilePart {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

export interface TestUser {
  id: number;
  username: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface TestProject {
  id: number;
  pkey: string;
  name: string;
}

export interface TestTeam {
  id: number;
  name: string;
}

export type StoryType = 'USER_STORY' | 'DEFECT' | 'TECHNICAL';
type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

// 1x1 opaque PNG; the server re-encodes it.
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

export const uniq = (prefix = 'qa'): string => `${prefix}-${randomBytes(4).toString('hex')}`;

export const randomPassword = (): string => `Pw-${randomBytes(12).toString('base64url')}`;

export function projectKey(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  return Array.from(randomBytes(8), (b) => letters[b % letters.length]).join('');
}

export const addDays = (days: number, from = new Date()): string => {
  const date = new Date(`${dayOf(from)}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export const today = (): string => addDays(0);

export interface TestRelease {
  id: number;
  name: string;
  state: string;
  startDate: string;
  endDate: string;
}

export interface TestSprint {
  id: number;
  index: number;
  /** Reference in the project, `S7`. */
  ref: string;
  goal: string;
  state: string;
  startDate: string;
  endDate: string;
}

export type TaskState = 'TODO' | 'IN_PROGRESS' | 'DONE';

export interface TestTask {
  id: number;
  uid: number;
  name: string;
  state: TaskState;
  rank: number;
  estimation: number | null;
  blocked: boolean;
  storyId: number | null;
  type: string;
  responsible: { id: number } | null;
  color: string | null;
  notes?: string | null;
}

export interface TestStoryTemplate {
  id: number;
  name: string;
  description: string | null;
  storyType: StoryType | null;
  tasks: { name: string; estimation: number | null; color: string | null }[];
}

/**
 * A path of the application ('/projects/1', '/api/v1/me') as a URL relative to the run's `baseURL`, which ends with
 * the base path Kanop is served under (`KANOP_E2E_BASE_PATH`, `/` by default). Playwright resolves a path that starts
 * with '/' against the host, dropping that base path.
 */
export const app = (path: string): string => (path.startsWith('/') ? path.slice(1) : path);

export const BASE_PATH = (process.env['KANOP_E2E_BASE_PATH'] ?? '').replace(/\/+$/, '');

/** A storage key, channel or lock name of the app as `src/app/core/instance-key.ts` scopes it to the base path. */
export const instanceKey = (name: string): string => (BASE_PATH ? `${name}@${BASE_PATH}` : name);

export class Api {
  constructor(readonly ctx: APIRequestContext) {}

  private async xsrf(): Promise<string> {
    const { cookies } = await this.ctx.storageState();
    return cookies.find((c) => c.name === '__Host-XSRF-TOKEN')?.value ?? '';
  }

  async send(
    method: Method,
    path: string,
    data?: unknown,
    extraHeaders: Record<string, string> = {},
  ): Promise<APIResponse> {
    const headers: Record<string, string> = { Accept: 'application/json', ...extraHeaders };
    if (method !== 'GET') {
      headers['X-XSRF-TOKEN'] = await this.xsrf();
    }
    return this.ctx.fetch(app(path), { method, headers, data });
  }

  async call<T = Json>(
    method: Method,
    path: string,
    data?: unknown,
    headers?: Record<string, string>,
  ): Promise<T> {
    const response = await this.send(method, path, data, headers);
    await this.assertOk(response, `${method} ${path}`);
    const body = await response.text();
    return (body ? JSON.parse(body) : undefined) as T;
  }

  private async assertOk(response: APIResponse, label: string) {
    if (!response.ok()) {
      throw new Error(`${label} failed with ${response.status()}: ${await response.text()}`);
    }
  }

  get<T = Json>(path: string) {
    return this.call<T>('GET', path);
  }
  post<T = Json>(path: string, data?: unknown, headers?: Record<string, string>) {
    return this.call<T>('POST', path, data, headers);
  }
  put<T = Json>(path: string, data?: unknown) {
    return this.call<T>('PUT', path, data);
  }
  delete(path: string) {
    return this.call<void>('DELETE', path);
  }

  /** A multipart POST, e.g. a file with `{ file: { name, mimeType, buffer } }`. */
  async upload<T = Json>(path: string, multipart: Record<string, string | FilePart>): Promise<T> {
    const response = await this.ctx.fetch(app(path), {
      method: 'POST',
      headers: { Accept: 'application/json', 'X-XSRF-TOKEN': await this.xsrf() },
      multipart,
    });
    await this.assertOk(response, `POST ${path}`);
    return (await response.json()) as T;
  }

  async login(username: string, password: string): Promise<void> {
    await this.ctx.get(app('/api/v1/auth/config'));
    const response = await this.ctx.post(app('/api/v1/auth/login'), {
      form: { username, password },
      headers: { 'X-XSRF-TOKEN': await this.xsrf(), Accept: 'application/json' },
    });
    await this.assertOk(response, 'login');
  }

  async cookies() {
    return (await this.ctx.storageState()).cookies;
  }

  async createProject(
    options: {
      privateProject?: boolean;
      name?: string;
      pkey?: string;
      poker?: string;
      type?: 'SCRUM' | 'KANBAN';
      teamId?: number;
    } = {},
  ): Promise<TestProject> {
    const pkey = options.pkey ?? projectKey();
    const name = options.name ?? uniq('proj');
    const project = await this.post<{ id: number }>('/api/v1/projects', {
      pkey,
      name,
      description: '',
      startDate: today(),
      privateProject: options.privateProject ?? true,
      planningPoker: options.poker ?? 'FIBONACCI',
      ...(options.type ? { type: options.type } : {}),
      ...(options.teamId ? { teamId: options.teamId } : {}),
    });
    return { id: project.id, pkey, name };
  }

  /** The project export zip, as the General settings download it. */
  async exportProject(projectId: number): Promise<Buffer> {
    const response = await this.send('GET', `/api/v1/projects/${projectId}/export`);
    await this.assertOk(response, `GET export of project ${projectId}`);
    return response.body();
  }

  /** A team owned by the caller (owner and Scrum Master). */
  createTeam(name = uniq('team')) {
    return this.post<TestTeam>('/api/v1/teams', { name, description: null });
  }

  setTeamRole(teamId: number, userId: number, role: 'SCRUM_MASTER' | 'TEAM_MEMBER') {
    return this.put<TestTeam>(`/api/v1/teams/${teamId}/members/${userId}`, { role });
  }

  setRoles(projectId: number, userId: number, roles: string[]) {
    return this.put(`/api/v1/projects/${projectId}/members/${userId}`, { roles });
  }

  createFeature(
    projectId: number,
    name = uniq('feat'),
    options: { type?: 'FUNCTIONAL' | 'ENABLER'; tags?: string[] } = {},
  ) {
    return this.post<{ id: number; uid: number; name: string }>(
      `/api/v1/projects/${projectId}/features`,
      {
        name,
        description: '',
        notes: '',
        color: '#3b82f6',
        businessValue: 0,
        type: options.type ?? 'FUNCTIONAL',
        tags: options.tags ?? [],
      },
    );
  }

  createStory(
    projectId: number,
    options: {
      name?: string;
      type?: StoryType;
      featureId?: number;
      dependsOnId?: number;
      templateId?: number;
      tags?: string[];
      headers?: Record<string, string>;
    } = {},
  ) {
    return this.post<{ id: number; uid: number; name: string }>(
      `/api/v1/projects/${projectId}/stories`,
      {
        name: options.name ?? uniq('story'),
        type: options.type ?? 'USER_STORY',
        description: '',
        notes: '',
        businessValue: 0,
        featureId: options.featureId ?? null,
        dependsOnId: options.dependsOnId ?? null,
        ...(options.templateId ? { templateId: options.templateId } : {}),
        ...(options.tags ? { tags: options.tags } : {}),
      },
      options.headers,
    );
  }

  acceptStory(projectId: number, storyId: number) {
    return this.post(`/api/v1/projects/${projectId}/stories/${storyId}/accept`);
  }

  /** Moves a story of a Kanban project to the first column of the category. */
  async moveKanbanStory(
    projectId: number,
    storyId: number,
    category: 'TODO' | 'IN_PROGRESS' | 'DONE',
  ) {
    const columns = await this.get<{ id: number; category: string }[]>(
      `/api/v1/projects/${projectId}/board-columns?board=KANBAN`,
    );
    const column = columns.find((item) => item.category === category)!;
    return this.put(`/api/v1/projects/${projectId}/kanban/stories/${storyId}`, {
      columnId: column.id,
    });
  }

  estimateStory(projectId: number, storyId: number, effort: number | null) {
    return this.put(`/api/v1/projects/${projectId}/stories/${storyId}/estimate`, { effort });
  }

  async readyStory(
    projectId: number,
    options: {
      name?: string;
      effort?: number;
      dependsOnId?: number;
      featureId?: number;
      tags?: string[];
    } = {},
  ) {
    const story = await this.createStory(projectId, {
      name: options.name,
      dependsOnId: options.dependsOnId,
      featureId: options.featureId,
      tags: options.tags,
    });
    await this.acceptStory(projectId, story.id);
    await this.estimateStory(projectId, story.id, options.effort ?? 3);
    return story;
  }

  createRelease(
    projectId: number,
    options: { name?: string; startDate?: string; endDate?: string; vision?: string } = {},
  ) {
    return this.post<TestRelease>(`/api/v1/projects/${projectId}/releases`, {
      name: options.name ?? uniq('rel'),
      vision: options.vision ?? '',
      startDate: options.startDate ?? today(),
      endDate: options.endDate ?? addDays(89),
    });
  }

  createSprint(
    projectId: number,
    releaseId: number,
    options: { goal?: string; startDate: string; endDate: string },
  ) {
    return this.post<TestSprint>(`/api/v1/projects/${projectId}/releases/${releaseId}/sprints`, {
      goal: options.goal ?? uniq('goal'),
      startDate: options.startDate,
      endDate: options.endDate,
    });
  }

  generateSprints(projectId: number, releaseId: number, durationDays = 14) {
    return this.post<TestSprint[]>(
      `/api/v1/projects/${projectId}/releases/${releaseId}/sprints/generate`,
      { durationDays },
    );
  }

  planStory(projectId: number, storyId: number, sprintId: number) {
    return this.post(`/api/v1/projects/${projectId}/stories/${storyId}/plan`, { sprintId });
  }

  doneStory(projectId: number, storyId: number) {
    return this.post(`/api/v1/projects/${projectId}/stories/${storyId}/done`);
  }

  activateSprint(projectId: number, sprintId: number) {
    return this.post(`/api/v1/projects/${projectId}/sprints/${sprintId}/activate`);
  }

  closeSprint(projectId: number, sprintId: number) {
    return this.post(`/api/v1/projects/${projectId}/sprints/${sprintId}/close`);
  }

  activateRelease(projectId: number, releaseId: number) {
    return this.post(`/api/v1/projects/${projectId}/releases/${releaseId}/activate`);
  }

  listSprints(projectId: number, releaseId: number) {
    return this.get<TestSprint[]>(`/api/v1/projects/${projectId}/releases/${releaseId}/sprints`);
  }

  listReleases(projectId: number) {
    return this.get<TestRelease[]>(`/api/v1/projects/${projectId}/releases`);
  }

  listSprintStories(projectId: number, sprintId: number) {
    return this.get<{ id: number; uid: number; name: string; state: string }[]>(
      `/api/v1/projects/${projectId}/stories?sprintId=${sprintId}`,
    );
  }

  /** Project tags of the catalogue, so items can carry them. */
  async createTags(projectId: number, names: string[], color = '#297afc') {
    for (const name of names) {
      await this.post(`/api/v1/projects/${projectId}/tags`, { name, color });
    }
  }

  createStoryTask(
    projectId: number,
    storyId: number,
    options: {
      name?: string;
      estimation?: number;
      tags?: string[];
      color?: string;
      notes?: string;
    } = {},
  ) {
    return this.post<TestTask>(`/api/v1/projects/${projectId}/stories/${storyId}/tasks`, {
      name: options.name ?? uniq('task'),
      description: '',
      notes: options.notes ?? '',
      estimation: options.estimation ?? 4,
      color: options.color ?? null,
      ...(options.tags ? { tags: options.tags } : {}),
    });
  }

  createSprintTask(
    projectId: number,
    sprintId: number,
    type: 'URGENT' | 'RECURRENT',
    options: { name?: string; estimation?: number } = {},
  ) {
    return this.post<TestTask>(`/api/v1/projects/${projectId}/sprints/${sprintId}/tasks`, {
      name: options.name ?? uniq('task'),
      description: '',
      notes: '',
      estimation: options.estimation ?? 2,
      color: null,
      type,
    });
  }

  setTaskState(projectId: number, taskId: number, state: TaskState) {
    return this.put<TestTask>(`/api/v1/projects/${projectId}/tasks/${taskId}/state`, { state });
  }

  takeTask(projectId: number, taskId: number) {
    return this.post<TestTask>(`/api/v1/projects/${projectId}/tasks/${taskId}/take`);
  }

  getTask(projectId: number, taskId: number) {
    return this.get<TestTask>(`/api/v1/projects/${projectId}/tasks/${taskId}`);
  }

  listSprintTasks(projectId: number, sprintId: number) {
    return this.get<TestTask[]>(`/api/v1/projects/${projectId}/sprints/${sprintId}/tasks`);
  }

  createStoryTemplate(
    projectId: number,
    taskNames: string[],
    name = uniq('tpl'),
    options: { storyType?: StoryType; description?: string } = {},
  ) {
    return this.post<{ id: number; name: string }>(
      `/api/v1/projects/${projectId}/story-templates`,
      {
        name,
        ...options,
        tasks: taskNames.map((taskName) => ({ name: taskName })),
      },
    );
  }

  listStoryTemplates(projectId: number) {
    return this.get<TestStoryTemplate[]>(`/api/v1/projects/${projectId}/story-templates`);
  }

  listStoryTasks(projectId: number, storyId: number) {
    return this.get<(TestTask & { sprintId: number | null })[]>(
      `/api/v1/projects/${projectId}/stories/${storyId}/tasks`,
    );
  }

  listStories(projectId: number, bucket: 'SANDBOX' | 'BACKLOG') {
    return this.get<{ id: number; uid: number; name: string; rank: number }[]>(
      `/api/v1/projects/${projectId}/stories?bucket=${bucket}`,
    );
  }
}

interface Fixtures {
  newApi: () => Promise<Api>;
  newUser: () => Promise<{ user: TestUser; api: Api }>;
  adminApi: Api;
  securityPolicyViolations: string[];
}

/** What Chromium logs for a refused script, style or image, and for a permissions policy it cannot apply. */
export const SECURITY_POLICY_MESSAGE = /content[- ]security[- ]policy|permissions[- ]policy/i;

export const test = base.extend<Fixtures>({
  // Every spec runs under the server's content security and permissions policies: a refusal or a policy
  // error logged by any page of the test's context fails that test.
  securityPolicyViolations: [
    async ({ context }, use) => {
      const violations: string[] = [];
      context.on('console', (message) => {
        if (SECURITY_POLICY_MESSAGE.test(message.text())) {
          violations.push(message.text());
        }
      });
      await use(violations);
      expect(violations, 'security policy messages in the console').toEqual([]);
    },
    { auto: true },
  ],

  newApi: async ({ baseURL }, use) => {
    const contexts: APIRequestContext[] = [];
    await use(async () => {
      const ctx = await playwrightRequest.newContext({ baseURL });
      contexts.push(ctx);
      return new Api(ctx);
    });
    await Promise.all(contexts.map((c) => c.dispose()));
  },

  newUser: async ({ newApi, adminApi }, use) => {
    await use(() =>
      createUser(newApi, adminApi, {
        username: uniq('u'),
        email: `${uniq('mail')}@example.test`,
        password: randomPassword(),
        firstName: 'Quinn',
        lastName: uniq('Tester'),
      }),
    );
  },

  adminApi: async ({ newApi }, use) => {
    const api = await newApi();
    await api.login('e2e.admin', process.env['KANOP_ADMIN_PASSWORD']!);
    await use(api);
  },
});

export { expect };

/** Runs the tests of the calling `describe` against the server that playwright.config.ts starts with a branding folder. */
export function useBrandedServer(): void {
  test.use({ baseURL: process.env['KANOP_E2E_BRANDED_URL'] });
}

/**
 * Creates an active account through the administration API and signs it in. A self-registered account would wait
 * for the activation link mailed to it, which the specs cannot read (no mailbox in e2e).
 */
export async function createUser(
  newApi: () => Promise<Api>,
  admin: Api,
  user: Omit<TestUser, 'id'>,
): Promise<{ user: TestUser; api: Api }> {
  const { id } = await admin.post<{ id: number }>('/api/v1/admin/users', user);
  const api = await newApi();
  await api.login(user.username, user.password);
  return { user: { ...user, id }, api };
}

export async function loginAs(page: Page, user: Pick<TestUser, 'username' | 'password'>) {
  await page.goto(app('/login'));
  await page.getByTestId('kn-login-username-input').fill(user.username);
  await page.getByTestId('kn-login-password-input').fill(user.password);
  await page.getByTestId('kn-login-submit-button').click();
  await expect(page).toHaveURL(/\/projects$/);
}

export async function openAs(page: Page, api: Api, path: string) {
  await page.context().addCookies(await api.cookies());
  await page.goto(app(path));
}

export const dialog = (page: Page): Locator => page.getByRole('dialog');

/** Creates a token from the open access tokens page and returns its value, shown once. */
export async function createToken(
  page: Page,
  options: {
    name: string;
    expiry?: string;
    api?: boolean;
    scimOnly?: boolean;
    readOnly?: boolean;
    /** Ids of the only projects the token reaches; omitted: every project. */
    projectIds?: number[];
  },
): Promise<string> {
  await page.getByTestId('kn-access-tokens-create-button').click();
  await page.getByTestId('kn-token-create-name-input').fill(options.name);
  if (options.expiry) {
    await page
      .getByTestId('kn-token-create-expiry-select')
      .locator('xpath=ancestor::tui-textfield[1]')
      .click();
    await page.getByRole('option', { name: options.expiry }).first().click();
  }
  if (options.api) {
    await page.getByTestId('kn-token-create-scope-api-checkbox').check();
  }
  if (options.scimOnly) {
    await page.getByTestId('kn-token-create-scope-mcp-checkbox').uncheck();
    await page.getByTestId('kn-token-create-scope-scim-checkbox').check();
  }
  if (options.readOnly) {
    await page.getByTestId('kn-token-create-level-READ').check();
  }
  for (const id of options.projectIds ?? []) {
    await page.getByTestId('kn-token-create-projects-input').click();
    await page.getByTestId(`kn-token-create-projects-option-${id}`).click();
  }
  if (options.projectIds?.length) {
    await page.keyboard.press('Escape');
  }
  await page.getByTestId('kn-token-create-submit-button').click();
  const value = page.getByTestId('kn-token-reveal-value');
  await expect(value).toBeVisible();
  return (await value.innerText()).trim();
}

/**
 * A story row of a list-mode list shows its name on one line (cut when too long) with a good part of the
 * row, shows its key whole, and keeps its state inside the row. `prefix` is the row's test id prefix (`kn-story-row`, `kn-plan-story-<uid>`).
 */
export async function expectReadableListRow(row: Locator, prefix: string) {
  const name = row.getByTestId(`${prefix}-name`);
  const state = row.getByTestId(`${prefix}-state`);
  await expect(name).toBeVisible();
  await expect(state).toBeVisible();
  const [rowBox, nameBox, stateBox] = await Promise.all(
    [row, name, state].map(async (locator) => (await locator.boundingBox())!),
  );
  const key = row.getByTestId(`${prefix}-key`);
  expect(await key.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  // A cut state label ends with an ellipsis, never mid-letter.
  const label = await state.evaluate((el) => {
    const text = el.firstElementChild as HTMLElement;
    return {
      cut: text.scrollWidth > text.clientWidth + 1,
      ellipsis: getComputedStyle(text).textOverflow,
    };
  });
  expect(label.cut ? label.ellipsis : 'ellipsis').toBe('ellipsis');
  expect(stateBox.x).toBeGreaterThanOrEqual(rowBox.x);
  expect(stateBox.x + stateBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width + 0.5);
  const shown = await name.evaluate((el) => ({
    lines: Math.round(
      el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight),
    ),
    cut: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1,
  }));
  expect(shown.lines).toBe(1);
  // A cut name still shows more than a word or two (12rem), or most of a row narrower than that.
  expect(shown.cut ? nameBox.width : Infinity).toBeGreaterThanOrEqual(
    Math.min(192, rowBox.width * 0.75),
  );
}

/**
 * The tags shown in a note tags row (the ones left out for want of room have no box), with their
 * right edge and whether their name is cut.
 */
export async function shownTags(
  row: Locator,
): Promise<{ name: string; width: number; right: number; cut: boolean; size: string }[]> {
  return row.getByTestId('kn-note-tag').evaluateAll((items) =>
    (items as HTMLElement[])
      .filter((label) => label.offsetParent !== null)
      .map((label) => {
        const box = label.getBoundingClientRect();
        // scrollWidth and clientWidth are rounded: a name short of its box by a fraction of a
        // pixel gets its ellipsis while both read the same. The text's own width is not rounded.
        const text = document.createRange();
        text.selectNodeContents(label);
        const style = getComputedStyle(label);
        const needed =
          text.getBoundingClientRect().width +
          parseFloat(style.paddingLeft) +
          parseFloat(style.paddingRight);
        return {
          name: label.textContent ?? '',
          width: box.width,
          right: box.right,
          cut: needed > box.width + 0.01,
          size: getComputedStyle(label).fontSize,
        };
      }),
  );
}

/** A tag is shown whole, or cut to no less than a few readable letters (3.5rem). */
export function expectReadableTag(tag: { width: number; cut: boolean }, message: string) {
  expect(tag.cut ? tag.width : Infinity, message).toBeGreaterThanOrEqual(56);
}

export async function pickOption(page: Page, testId: string, option: string | RegExp) {
  await page.getByTestId(testId).locator('xpath=ancestor::tui-textfield[1]').click();
  await page.getByRole('option', { name: option }).first().click();
}

/**
 * `pickOption` with the keyboard, for a select low on a page. A click on the option makes
 * Playwright scroll the page to it even when the open list is in view (recorded: +397px), Taiga's
 * fixed dropdown follows its field a frame late, and the click lands outside the list, which
 * closes. Focusing the option without scrolling and pressing Enter moves nothing.
 */
export async function pickOptionByKeyboard(page: Page, testId: string, option: string | RegExp) {
  await page.getByTestId(testId).locator('xpath=ancestor::tui-textfield[1]').click();
  await page
    .getByRole('option', { name: option })
    .first()
    .evaluate((element: HTMLElement) => element.focus({ preventScroll: true }));
  await page.keyboard.press('Enter');
}

/** Theme and language live in the Display settings (user menu > Settings). */
export async function choosePreference(
  page: Page,
  kind: 'theme' | 'language',
  value: 'system' | 'light' | 'dark' | 'en' | 'fr',
) {
  if (!(await page.getByTestId('kn-profile-preferences-page').isVisible())) {
    await chooseUserMenuEntry(page, 'settings');
    await page.getByTestId('kn-settings-nav-display').click();
  }
  await page.getByTestId(`kn-profile-preferences-${kind}-select`).click();
  await page.getByTestId(`kn-profile-preferences-${kind}-${value}-option`).click();
}

export const notification = (page: Page, text: string | RegExp): Locator =>
  page.getByText(text).first();

/**
 * Opens the user menu and picks an entry. Waits for a menu still closing from the previous pick,
 * whose entries would otherwise match twice.
 */
export async function chooseUserMenuEntry(
  page: Page,
  entry: 'my-tasks' | 'profile' | 'settings' | 'logout',
) {
  await expect(page.locator('tui-data-list [tuiOption]')).toHaveCount(0);
  await page.getByTestId('kn-shell-user-menu-button').click();
  await page.getByTestId(`kn-shell-${entry}-button`).click();
}
