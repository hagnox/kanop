// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { ScriptStatusBadge } from './script-status-badge';

describe('ScriptStatusBadge', () => {
  let fixture: ComponentFixture<ScriptStatusBadge>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ScriptStatusBadge,
        TranslocoTestingModule.forRoot({
          langs: { en: { admin: { scripting: { status: { DEAD: 'Dead', OK: 'OK' } } } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(ScriptStatusBadge);
  });

  it('shows the translated status with a negative appearance for failures', async () => {
    fixture.componentRef.setInput('status', 'DEAD');
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const badge = host.querySelector('[tuiBadge]')!;
    expect(badge.textContent?.trim()).toBe('Dead');
    expect(badge.getAttribute('data-appearance')).toBe('negative');
    expect(host.getAttribute('data-status')).toBe('DEAD');
  });

  it('uses a positive appearance for OK', async () => {
    fixture.componentRef.setInput('status', 'OK');
    await fixture.whenStable();
    const badge = (fixture.nativeElement as HTMLElement).querySelector('[tuiBadge]')!;
    expect(badge.getAttribute('data-appearance')).toBe('positive');
  });
});
