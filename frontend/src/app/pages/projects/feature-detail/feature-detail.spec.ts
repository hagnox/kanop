// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { feature, story } from '../../../core/backlog/testing';
import { flushComments } from '../../../core/comments/testing';
import { flushDocBacklinks } from '../../../core/docs/testing';
import { ProjectContext } from '../../../core/project/project-context';
import { Project, ProjectRole } from '../../../model/project';
import { FeatureDetail } from './feature-detail';

function project(roles: ProjectRole[]): Project {
  return {
    id: 5,
    pkey: 'KAN',
    name: 'Kanop',
    description: null,
    startDate: null,
    endDate: null,
    privateProject: false,
    archived: false,
    planningPoker: 'FIBONACCI',
    owner: { id: 9, username: 'o', firstName: 'O', lastName: 'O' },
    myRoles: roles,
    owned: false,
    team: { id: 1, name: 'Team' },
  };
}

describe('FeatureDetail', () => {
  let fixture: ComponentFixture<FeatureDetail>;
  let http: HttpTestingController;
  const el = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`[data-testid="${id}"]`);

  async function setup(roles: ProjectRole[]) {
    await TestBed.configureTestingModule({
      imports: [
        FeatureDetail,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: vi.fn(() => of(undefined)) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(ProjectContext).set(project(roles));
    fixture = TestBed.createComponent(FeatureDetail);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('featureId', 3);
    await fixture.whenStable();
  }

  async function open(roles: ProjectRole[]) {
    await setup(roles);
    http.expectOne('/api/v1/projects/5/features/3').flush(feature({ id: 3, uid: 2, name: 'Auth' }));
    await fixture.whenStable();
    http.match('/api/v1/projects/5/releases').forEach((request) => request.flush([]));
    flushComments(http);
    flushDocBacklinks(http);
    await fixture.whenStable();
  }

  afterEach(() => {
    flushComments(http);
    flushDocBacklinks(http);
    http.match('/api/v1/projects/5/releases').forEach((request) => request.flush([]));
    http.verify();
  });

  it('shows the feature with its tabs and saves the edited form', async () => {
    await open(['PRODUCT_OWNER']);
    expect(el('kn-feature-detail-name')?.textContent).toBe('Auth');
    expect(el('kn-feature-detail-uid')?.textContent?.trim()).toBe('KAN-F2');
    for (const tab of ['details', 'comments', 'stories', 'history', 'docs']) {
      expect(el(`kn-feature-detail-tab-${tab}`)).toBeTruthy();
    }
    const name = el('kn-feature-detail-name-input')!;
    name.value = 'Login';
    name.dispatchEvent(new Event('input'));
    el('kn-feature-detail-save-button')!.click();
    await fixture.whenStable();
    const request = http.expectOne({ method: 'PUT', url: '/api/v1/projects/5/features/3' });
    expect(request.request.body.name).toBe('Login');
    request.flush(feature({ id: 3, name: 'Login' }));
    await fixture.whenStable();
    expect(el('kn-feature-detail-name')?.textContent).toBe('Login');
  });

  it('closes on Escape, asking first when the form has edits, but not while a dropdown is open', async () => {
    await open(['PRODUCT_OWNER']);
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    const answer = vi.spyOn(TestBed.inject(TuiDialogService), 'open').mockReturnValue(of(false));
    const name = el('kn-feature-detail-name-input')!;
    const escape = () =>
      name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    name.setAttribute('aria-expanded', 'true');
    escape();
    expect(closed).toBe(0);
    name.removeAttribute('aria-expanded');
    name.value = 'Login';
    name.dispatchEvent(new Event('input'));
    escape();
    expect(answer).toHaveBeenCalled();
    expect(closed).toBe(0);
    name.value = 'Auth';
    name.dispatchEvent(new Event('input'));
    fixture.componentInstance['form'].markAsPristine();
    escape();
    expect(closed).toBe(1);
  });

  it('gives the tabs and their panels the ARIA tab roles', async () => {
    await open(['PRODUCT_OWNER']);
    await fixture.whenStable();
    const tab = el('kn-feature-detail-tab-details')!;
    expect(tab.closest('[role="tablist"]')).toBeTruthy();
    expect(tab.getAttribute('role')).toBe('tab');
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(tab.getAttribute('aria-controls')).toBe('kn-feature-detail-panel-details');
    const panel = (fixture.nativeElement as HTMLElement).querySelector(
      '#kn-feature-detail-panel-details',
    )!;
    expect(panel.getAttribute('role')).toBe('tabpanel');
    expect(panel.getAttribute('aria-label')).toBe('details.tabs.details');
    expect(el('kn-feature-detail-tab-stories')!.getAttribute('aria-selected')).toBe('false');
  });

  it('marks the feature done from the primary action', async () => {
    await open(['PRODUCT_OWNER']);
    el('kn-feature-detail-done-button')!.click();
    http
      .expectOne({ method: 'POST', url: '/api/v1/projects/5/features/3/done' })
      .flush(feature({ id: 3, state: 'DONE' }));
    await fixture.whenStable();
    expect(el('kn-feature-detail-reopen-button')).toBeTruthy();
  });

  it('closes only once a running action answered, so the page hears of the change first', async () => {
    await open(['PRODUCT_OWNER']);
    const events: string[] = [];
    fixture.componentInstance.changed.subscribe(() => events.push('changed'));
    fixture.componentInstance.closed.subscribe(() => events.push('closed'));
    el('kn-feature-detail-done-button')!.click();
    const request = http.expectOne({ method: 'POST', url: '/api/v1/projects/5/features/3/done' });
    await fixture.whenStable();

    el('kn-feature-detail-close-button')!.click();
    await fixture.whenStable();
    expect(events).toEqual([]);

    request.flush(feature({ id: 3, state: 'DONE' }));
    await fixture.whenStable();
    expect(events).toEqual(['changed', 'closed']);
  });

  it('lists the stories of the feature in the stories tab, read only for the team', async () => {
    await open(['TEAM_MEMBER']);
    expect(el('kn-feature-detail-readonly')).toBeTruthy();
    expect(el('kn-feature-detail-save-button')).toBeNull();
    el('kn-feature-detail-tab-stories')!.click();
    await fixture.whenStable();
    http
      .expectOne((r) => r.url === '/api/v1/projects/5/stories' && r.params.get('featureId') === '3')
      .flush([story({ uid: 4, name: 'Sign in' })]);
    await fixture.whenStable();
    expect(el('kn-feature-story-4')?.textContent).toContain('KAN-4');
  });

  it('shows not found for a deleted feature', async () => {
    await setup(['PRODUCT_OWNER']);
    http
      .expectOne('/api/v1/projects/5/features/3')
      .flush({ code: 'FEATURE_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(el('kn-feature-detail-not-found')).toBeTruthy();
  });
});
