// SPDX-License-Identifier: AGPL-3.0-only
import { APIRequestContext, request as playwrightRequest } from '@playwright/test';
import { Api, TestProject, expect, test, uniq } from './fixtures';

/*
 * Opt-in: needs Mailpit (docker/compose.yml, profile `mail`) and a Kanop backend started with
 * profile `mail` so it delivers to Mailpit. Run with:
 *   KANOP_E2E_MAIL=1 npm run e2e -- notifications
 * Optional: KANOP_E2E_MAIL_BASE_URL (Kanop, defaults to the configured base URL) and
 * KANOP_E2E_MAILPIT_URL (defaults to http://localhost:8025).
 * The default run skips every test of this file.
 */
const enabled = process.env['KANOP_E2E_MAIL'] === '1';
const kanopURL = process.env['KANOP_E2E_MAIL_BASE_URL'];
const mailpitURL = process.env['KANOP_E2E_MAILPIT_URL'] ?? 'http://localhost:8025';

interface MailSummary {
  ID: string;
  To: { Address: string }[];
  Subject: string;
}

interface MailDetail {
  Subject: string;
  Text: string;
}

class Mailpit {
  constructor(private readonly ctx: APIRequestContext) {}

  async to(address: string): Promise<MailSummary[]> {
    const response = await this.ctx.get('/api/v1/messages?limit=200');
    expect(response.ok()).toBe(true);
    const { messages } = (await response.json()) as { messages: MailSummary[] };
    return messages.filter((m) =>
      m.To.some((to) => to.Address.toLowerCase() === address.toLowerCase()),
    );
  }

  async texts(address: string): Promise<string[]> {
    const mails = await this.to(address);
    return Promise.all(
      mails.map(async (mail) => {
        const response = await this.ctx.get(`/api/v1/message/${mail.ID}`);
        expect(response.ok()).toBe(true);
        const detail = (await response.json()) as MailDetail;
        return `${detail.Subject}\n${detail.Text}`;
      }),
    );
  }
}

test.describe('follower mails through Mailpit', () => {
  test.skip(!enabled, 'set KANOP_E2E_MAIL=1 to run the mail scenarios');
  if (kanopURL) {
    test.use({ baseURL: kanopURL });
  }

  let mailCtx: APIRequestContext;
  let mailpit: Mailpit;

  test.beforeAll(async () => {
    mailCtx = await playwrightRequest.newContext({ baseURL: mailpitURL });
    mailpit = new Mailpit(mailCtx);
  });

  test.afterAll(async () => {
    await mailCtx?.dispose();
  });

  async function follow(api: Api, project: TestProject, storyId: number) {
    await api.put(`/api/v1/projects/${project.id}/stories/${storyId}/follow`);
  }

  test('a follower gets a mail when another member comments and when the state changes', async ({
    newUser,
  }) => {
    const follower = await newUser();
    const actor = await newUser();
    const optedOut = await newUser();
    const project = await follower.api.createProject();
    await follower.api.setRoles(project.id, actor.user.id, ['PRODUCT_OWNER']);
    await follower.api.setRoles(project.id, optedOut.user.id, ['TEAM_MEMBER']);
    const story = await follower.api.createStory(project.id, { name: uniq('mailed') });
    await follow(optedOut.api, project, story.id);
    await optedOut.api.put('/api/v1/me/preferences', {
      emailNotifications: false,
      language: 'en',
    });
    await follower.api.put('/api/v1/me/preferences', { emailNotifications: true, language: 'en' });

    const body = uniq('mail-comment');
    await actor.api.post(`/api/v1/projects/${project.id}/stories/${story.id}/comments`, { body });
    await expect
      .poll(async () => (await mailpit.texts(follower.user.email)).join('\n'), { timeout: 20_000 })
      .toContain(body);

    await actor.api.acceptStory(project.id, story.id);
    await expect
      .poll(async () => (await mailpit.to(follower.user.email)).length, { timeout: 20_000 })
      .toBe(2);
    const texts = await mailpit.texts(follower.user.email);
    expect(texts.some((text) => text.includes(`${project.pkey}-${story.uid}`))).toBe(true);
    expect(texts.join('\n')).toContain(`/projects/${project.id}/backlog`);

    expect(await mailpit.to(optedOut.user.email)).toHaveLength(0);
    expect(await mailpit.to(actor.user.email)).toHaveLength(0);
  });
});
