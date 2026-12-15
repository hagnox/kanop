// SPDX-License-Identifier: AGPL-3.0-only
import { Clipboard } from '@angular/cdk/clipboard';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminTestBed, byTestId, configureAdminTest } from '../../core/admin/testing';
import { Invitation } from '../../model/invitation';
import { Invitations } from './invitations';

const invitation = (patch: Partial<Invitation> = {}): Invitation => ({
  id: 1,
  email: 'guest@example.org',
  role: 'STAKEHOLDER',
  projectId: 5,
  teamId: null,
  portfolioId: null,
  invitedBy: { id: 2, username: 'sm', firstName: 'Sam', lastName: 'Master' },
  createdAt: '2026-12-01T10:00:00Z',
  expiresAt: '2026-12-15T10:00:00Z',
  expired: false,
  ...patch,
});

describe('Invitations', () => {
  let fixture: ComponentFixture<Invitations>;
  let bed: AdminTestBed;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);

  async function render(listed: Invitation[] = []) {
    bed = await configureAdminTest(Invitations);
    fixture = TestBed.createComponent(Invitations);
    fixture.componentRef.setInput('scope', 'project');
    fixture.componentRef.setInput('targetId', 5);
    fixture.componentRef.setInput('roles', ['STAKEHOLDER', 'PRODUCT_OWNER']);
    await fixture.whenStable();
    bed.http.expectOne('/api/v1/projects/5/invitations').flush(listed);
    await fixture.whenStable();
  }

  async function invite(email: string) {
    const input = el('kn-project-invitations-email-input') as HTMLInputElement;
    input.value = email;
    input.dispatchEvent(new Event('input'));
    el('kn-project-invitations-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  }

  afterEach(() => bed.http.verify());

  it('lists the pending invitations and flags the expired ones', async () => {
    await render([invitation(), invitation({ id: 2, email: 'late@example.org', expired: true })]);
    expect(el('kn-project-invitations-row-guest@example.org')?.textContent).toContain(
      'invitations.invitedBy',
    );
    expect(el('kn-project-invitations-expired-late@example.org')).toBeTruthy();
    expect(el('kn-project-invitations-expired-guest@example.org')).toBeNull();
  });

  it('asks for the address when the form is sent empty', async () => {
    await render();
    await invite('');
    expect(el('kn-project-invitations-email-error')?.textContent).toContain('validation.required');
  });

  it('says when nothing is pending', async () => {
    await render();
    expect(el('kn-project-invitations-empty')).toBeTruthy();
  });

  it('refuses an address that is not one, without calling the server', async () => {
    await render();
    await invite('not-an-address');
    expect(el('kn-project-invitations-email-error')?.textContent).toContain('validation.email');
  });

  it('sends the invitation with the default role and lists it', async () => {
    await render();
    await invite('guest@example.org');
    const post = bed.http.expectOne('/api/v1/projects/5/invitations');
    expect(post.request.body).toEqual({ email: 'guest@example.org', role: 'STAKEHOLDER' });
    post.flush({ invitation: invitation(), mailSent: true, link: null });
    await fixture.whenStable();
    expect(el('kn-project-invitations-row-guest@example.org')).toBeTruthy();
    expect(el('kn-project-invitations-link-notice')).toBeNull();
    expect(bed.notify).toHaveBeenCalledWith('invitations.sent', { appearance: 'positive' });
  });

  it('shows the link to pass on when the server sends no mail', async () => {
    await render();
    await invite('guest@example.org');
    bed.http.expectOne('/api/v1/projects/5/invitations').flush({
      invitation: invitation(),
      mailSent: false,
      link: 'https://kanop.test/register?token=abc',
    });
    await fixture.whenStable();
    const link = el('kn-project-invitations-link') as HTMLInputElement;
    expect(link.value).toBe('https://kanop.test/register?token=abc');
    expect(el('kn-project-invitations-link-notice')?.textContent).toContain('invitations.noMail');
    expect(bed.notify).not.toHaveBeenCalled();

    const copy = vi.spyOn(TestBed.inject(Clipboard), 'copy').mockReturnValue(true);
    el('kn-project-invitations-copy-button')!.click();
    expect(copy).toHaveBeenCalledWith('https://kanop.test/register?token=abc');
    expect(bed.notify).toHaveBeenCalledWith('invitations.copied', { appearance: 'positive' });
  });

  it('makes a new link for a pending address with its role and says the old one stops working', async () => {
    await render([invitation({ role: 'PRODUCT_OWNER' })]);
    el('kn-project-invitations-renew-guest@example.org')!.click();
    const post = bed.http.expectOne('/api/v1/projects/5/invitations');
    expect(post.request.body).toEqual({ email: 'guest@example.org', role: 'PRODUCT_OWNER' });
    post.flush({
      invitation: invitation({ role: 'PRODUCT_OWNER' }),
      mailSent: false,
      link: 'https://kanop.test/register?token=new',
    });
    await fixture.whenStable();
    expect((el('kn-project-invitations-link') as HTMLInputElement).value).toBe(
      'https://kanop.test/register?token=new',
    );
    expect(bed.notify).toHaveBeenCalledWith('invitations.renewed', { appearance: 'positive' });
  });

  it('revokes an invitation after a destructive confirm', async () => {
    await render([invitation()]);
    el('kn-project-invitations-revoke-guest@example.org')!.click();
    expect(bed.confirm).toHaveBeenCalled();
    bed.http.expectOne({ method: 'DELETE', url: '/api/v1/projects/5/invitations/1' }).flush(null);
    await fixture.whenStable();
    expect(el('kn-project-invitations-row-guest@example.org')).toBeNull();
    expect(bed.notify).toHaveBeenCalledWith('invitations.revoked', { appearance: 'positive' });
  });
});
