// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { Observable, of, throwError } from 'rxjs';
import { EmailRequest } from './email-request';

@Component({
  imports: [EmailRequest],
  template: `<kn-email-request texts="demo" testIds="kn-demo" [send]="send">
    <p knNotice data-testid="kn-demo-notice">notice</p>
    <a data-testid="kn-demo-back">back</a>
  </kn-email-request>`,
})
class Host {
  sent: string[] = [];
  result: () => Observable<void> = () => of(undefined);
  readonly send = (email: string) => {
    this.sent.push(email);
    return this.result();
  };
}

describe('EmailRequest', () => {
  let fixture: ComponentFixture<Host>;
  const notify = vi.fn(() => of(undefined));
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function submit(email: string): Promise<void> {
    const input = el('kn-demo-email-input') as HTMLInputElement;
    input.value = email;
    input.dispatchEvent(new Event('input'));
    el('kn-demo-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        Host,
        TranslocoTestingModule.forRoot({
          langs: { en: { demo: { title: 'Demo title', confirmation: 'Sent if known' } }, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga(), { provide: TuiNotificationService, useValue: { open: notify } }],
    }).compileComponents();
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
  });

  it('takes its texts and test ids from the prefixes and projects the notice and the links', () => {
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Demo title');
    expect(el('kn-demo-notice')).toBeTruthy();
    expect(el('kn-demo-back')).toBeTruthy();
  });

  it('sends the trimmed address and then shows only the confirmation', async () => {
    await submit('  alice@example.org ');
    expect(fixture.componentInstance.sent).toEqual(['alice@example.org']);
    expect(el('kn-demo-confirmation')!.textContent).toContain('Sent if known');
    expect(el('kn-demo-email-input')).toBeNull();
    expect(el('kn-demo-notice')).toBeNull();
  });

  it('sends nothing for an invalid address and keeps the form after a failure', async () => {
    await submit('not-an-email');
    expect(fixture.componentInstance.sent).toEqual([]);
    fixture.componentInstance.result = () => throwError(() => new Error('down'));
    await submit('alice@example.org');
    expect(notify).toHaveBeenCalled();
    expect(el('kn-demo-confirmation')).toBeNull();
    expect(el('kn-demo-submit-button')).toBeTruthy();
  });
});
