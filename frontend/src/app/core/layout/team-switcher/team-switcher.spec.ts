// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { Team } from '../../../model/team';
import { mountPortals, settlePortals } from '../../testing-root';
import { TeamSwitcher } from './team-switcher';

@Component({ template: '' })
class Blank {}

describe('TeamSwitcher', () => {
  let fixture: ComponentFixture<TeamSwitcher>;
  let http: HttpTestingController;
  const el = (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        TeamSwitcher,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: '**', component: Blank }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TeamSwitcher);
    await fixture.whenStable();
    mountPortals();
    document.body.appendChild(fixture.nativeElement);
  });

  afterEach(() => {
    http.verify();
    (fixture.nativeElement as HTMLElement).remove();
  });

  async function open(): Promise<void> {
    el('kn-team-switcher-button')!.click();
    await settlePortals();
  }

  it('loads the managed teams when opened and opens the chosen one', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await open();
    expect(el('kn-team-switcher-loading')).toBeTruthy();
    http.expectOne('/api/v1/teams').flush([{ id: 4, name: 'Platform' } as Team]);
    await settlePortals();
    expect(el('kn-team-switcher-option-4')?.textContent?.trim()).toBe('Platform');
    expect(el('kn-team-switcher-all')?.getAttribute('href')).toBe('/teams');
    el('kn-team-switcher-option-4')!.click();
    expect(navigate).toHaveBeenCalledWith(['/teams', 4]);
  });

  it('says when the user manages no team', async () => {
    await open();
    http.expectOne('/api/v1/teams').flush([]);
    await settlePortals();
    expect(el('kn-team-switcher-empty')).toBeTruthy();
  });

  it('offers a retry when the teams cannot be loaded', async () => {
    await open();
    http.expectOne('/api/v1/teams').flush(null, { status: 500, statusText: 'Error' });
    await settlePortals();
    expect(el('kn-team-switcher-error')).toBeTruthy();
    el('kn-team-switcher-retry-button')!.click();
    http.expectOne('/api/v1/teams').flush([]);
  });
});
