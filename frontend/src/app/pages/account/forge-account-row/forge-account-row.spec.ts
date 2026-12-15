// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { myForgeAccount } from '../../../core/scm/testing';
import { ForgeAccountRow } from './forge-account-row';

describe('ForgeAccountRow', () => {
  let fixture: ComponentFixture<ForgeAccountRow>;
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ForgeAccountRow,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(ForgeAccountRow);
  });

  it('closes the form when the entry gets its account, and shows the server error', async () => {
    fixture.componentRef.setInput('entry', myForgeAccount());
    fixture.componentRef.setInput('serverError', 'Taken');
    await fixture.whenStable();
    expect(el('kn-forge-account-3-login-error')!.textContent).toContain('Taken');
    fixture.componentRef.setInput(
      'entry',
      myForgeAccount({ account: { id: 1, login: 'tm-gh', confirmed: false, confirmedAt: null } }),
    );
    await fixture.whenStable();
    expect(el('kn-forge-account-3-login-input')).toBeNull();
    expect(el('kn-forge-account-3-pending')).toBeTruthy();
  });

  it('asks Bitbucket Cloud members for their account id, a colon included', async () => {
    const emitted: string[] = [];
    fixture.componentInstance.linkRequested.subscribe((login) => emitted.push(login));
    fixture.componentRef.setInput('entry', myForgeAccount({ forge: 'BITBUCKET_CLOUD' }));
    await fixture.whenStable();
    expect(el('kn-forge-account-3-account-id-hint')!.textContent).toContain(
      'forgeAccounts.accountIdHint',
    );
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('forgeAccounts.accountId');
    const input = el<HTMLInputElement>('kn-forge-account-3-login-input')!;
    input.value = '557058:4f1c2e3a-0b6d-4e8f-9a7b-1c2d3e4f5a6b';
    input.dispatchEvent(new Event('input'));
    el('kn-forge-account-3-link-button')!.click();
    await fixture.whenStable();
    expect(emitted).toEqual(['557058:4f1c2e3a-0b6d-4e8f-9a7b-1c2d3e4f5a6b']);
  });

  it('shows no account id hint for the other forges', async () => {
    fixture.componentRef.setInput('entry', myForgeAccount());
    await fixture.whenStable();
    expect(el('kn-forge-account-3-account-id-hint')).toBeNull();
  });

  it('gives the login field the height of its buttons', async () => {
    fixture.componentRef.setInput('entry', myForgeAccount());
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('tui-textfield')!.getAttribute('data-size')).toBe('m');
    expect(el('kn-forge-account-3-link-button')!.getAttribute('data-size')).toBe('m');
  });

  it('emits the trimmed login, and nothing while busy', async () => {
    const emitted: string[] = [];
    fixture.componentInstance.linkRequested.subscribe((login) => emitted.push(login));
    fixture.componentRef.setInput('entry', myForgeAccount());
    await fixture.whenStable();
    const input = el<HTMLInputElement>('kn-forge-account-3-login-input')!;
    input.value = ' octocat ';
    input.dispatchEvent(new Event('input'));
    el('kn-forge-account-3-link-button')!.click();
    await fixture.whenStable();
    expect(emitted).toEqual(['octocat']);
    fixture.componentRef.setInput('busy', true);
    await fixture.whenStable();
    el('kn-forge-account-3-link-button')!.click();
    expect(emitted).toEqual(['octocat']);
  });
});
