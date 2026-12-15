// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { connection } from '../../../core/scm/testing';
import { ScmConnection } from '../../../model/scm';
import { ScmWebhookSetup } from './scm-webhook-setup';

describe('ScmWebhookSetup', () => {
  let fixture: ComponentFixture<ScmWebhookSetup>;
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  async function render(value: ScmConnection) {
    await TestBed.configureTestingModule({
      imports: [
        ScmWebhookSetup,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(ScmWebhookSetup);
    fixture.componentRef.setInput('connection', value);
    await fixture.whenStable();
  }

  it('shows the webhook URL read only with a copy button', async () => {
    await render(connection({ id: 3 }));
    const url = query<HTMLInputElement>('kn-scm-connection-3-webhook-url')!;
    expect(url.value).toBe('https://kanop.example.org/api/v1/scm/webhooks/3');
    expect(url.readOnly).toBe(true);
    expect(query('kn-scm-connection-3-webhook-copy')).toBeTruthy();
  });

  it('lists the GitHub steps without a local network note on github.com', async () => {
    await render(connection({ id: 3 }));
    const steps = query('kn-scm-connection-3-webhook-steps')!.textContent!;
    for (const step of ['open', 'url', 'type', 'secret', 'events']) {
      expect(steps).toContain(`scm.webhook.GITHUB.${step}`);
    }
    expect(query('kn-scm-connection-3-webhook-local')).toBeNull();
  });

  it('lists the GitLab steps with the signing token and a note for a self-managed server', async () => {
    await render(connection({ id: 4, type: 'GITLAB', baseUrl: 'http://127.0.0.1:8929' }));
    const steps = query('kn-scm-connection-4-webhook-steps')!.textContent!;
    expect(steps).toContain('scm.webhook.GITLAB.secret');
    expect(steps).toContain('scm.webhook.GITLAB.events');
    expect(steps).not.toContain('scm.webhook.GITLAB.type');
    expect(query('kn-scm-connection-4-webhook-local')!.textContent).toContain(
      'scm.webhook.GITLAB.local',
    );
  });

  it('lists the Bitbucket Cloud steps without a content type step or a local network note', async () => {
    await render(connection({ id: 6, type: 'BITBUCKET_CLOUD', baseUrl: 'https://bitbucket.org' }));
    const steps = query('kn-scm-connection-6-webhook-steps')!.textContent!;
    for (const step of ['open', 'url', 'secret', 'events']) {
      expect(steps).toContain(`scm.webhook.BITBUCKET_CLOUD.${step}`);
    }
    expect(steps).not.toContain('scm.webhook.BITBUCKET_CLOUD.type');
    expect(query('kn-scm-connection-6-webhook-local')).toBeNull();
  });

  it.each(['GITEA', 'FORGEJO'] as const)(
    'lists the %s steps and its note on private addresses',
    async (type) => {
      await render(connection({ id: 5, type, baseUrl: 'https://git.acme.org' }));
      const steps = query('kn-scm-connection-5-webhook-steps')!.textContent!;
      for (const step of ['open', 'url', 'type', 'secret', 'events']) {
        expect(steps).toContain(`scm.webhook.${type}.${step}`);
      }
      expect(query('kn-scm-connection-5-webhook-local')!.textContent).toContain(
        `scm.webhook.${type}.local`,
      );
    },
  );
});
