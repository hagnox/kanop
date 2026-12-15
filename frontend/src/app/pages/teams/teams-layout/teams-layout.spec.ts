// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminTestBed, byTestId, configureAdminTest } from '../../../core/admin/testing';
import { Auth } from '../../../core/auth/auth';
import { team } from '../../../core/team/testing';
import { TeamsLayout } from './teams-layout';

describe('TeamsLayout', () => {
  let fixture: ComponentFixture<TeamsLayout>;
  let bed: AdminTestBed;
  const el = (testId: string) => byTestId(fixture.nativeElement as HTMLElement, testId);
  const items = () =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="kn-teams-item-name"]'),
    ).map((item) => item.textContent?.trim());

  beforeEach(async () => {
    bed = await configureAdminTest(TeamsLayout, [provideRouter([])]);
    fixture = TestBed.createComponent(TeamsLayout);
    await fixture.whenStable();
  });

  afterEach(() => bed.http.verify());

  it('shows the loader, then the teams sorted by name with their project count', async () => {
    expect(el('kn-teams-loading')).toBeTruthy();
    bed.http
      .expectOne('/api/v1/teams')
      .flush([team({ id: 5, name: 'Web', projects: [] }), team({ id: 4, name: 'Core' })]);
    await fixture.whenStable();
    expect(items()).toEqual(['Core', 'Web']);
    expect(el('kn-teams-item-4')?.getAttribute('href')).toBe('/4');
    expect(el('kn-teams-item-5')?.textContent).toContain('teams.projectCountOther');
    expect(el('kn-teams-item-4')?.textContent).toContain('teams.projectCountOne');
  });

  it('filters the list by name', async () => {
    bed.http
      .expectOne('/api/v1/teams')
      .flush([team({ id: 5, name: 'Web' }), team({ id: 4, name: 'Core' })]);
    await fixture.whenStable();
    const search = el('kn-teams-search-input') as HTMLInputElement;
    search.value = 'we';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(items()).toEqual(['Web']);

    search.value = 'zz';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(el('kn-teams-no-match')).toBeTruthy();
  });

  it("leaves clearing the search to Taiga's button: no native search input", async () => {
    bed.http.expectOne('/api/v1/teams').flush([]);
    await fixture.whenStable();
    const search = el('kn-teams-search-input') as HTMLInputElement;
    expect(search.type).toBe('text');
    expect(search.getAttribute('enterkeyhint')).toBe('search');
  });

  it('tells an administrator the list holds every team', async () => {
    bed.http.expectOne('/api/v1/teams').flush([]);
    await fixture.whenStable();
    expect(el('kn-teams-title-subtitle')?.textContent).toContain('teams.subtitle');
    expect(el('kn-teams-title-subtitle')?.textContent).not.toContain('teams.subtitleAdmin');

    TestBed.inject(Auth).me.set({
      id: 1,
      username: 'admin',
      email: 'admin@x.io',
      firstName: 'Ad',
      lastName: 'Min',
      admin: true,
    });
    await fixture.whenStable();
    expect(el('kn-teams-title-subtitle')?.textContent).toContain('teams.subtitleAdmin');
  });

  it('explains an empty list', async () => {
    bed.http.expectOne('/api/v1/teams').flush([]);
    await fixture.whenStable();
    expect(el('kn-teams-empty')?.textContent).toContain('teams.none');
    expect(el('kn-teams-create-button')).toBeTruthy();
  });

  it('shows the error with a retry', async () => {
    bed.http
      .expectOne('/api/v1/teams')
      .flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(el('kn-teams-error')).toBeTruthy();
    el('kn-teams-retry-button')!.click();
    bed.http.expectOne('/api/v1/teams').flush([team()]);
    await fixture.whenStable();
    expect(items()).toEqual(['Core']);
  });
});
