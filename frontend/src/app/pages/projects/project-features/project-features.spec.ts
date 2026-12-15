// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { feature } from '../../../core/backlog/testing';
import { flushComments } from '../../../core/comments/testing';
import { flushDocBacklinks } from '../../../core/docs/testing';
import { ProjectContext } from '../../../core/project/project-context';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../core/events/testing';
import { Feature } from '../../../model/backlog';
import { Project } from '../../../model/project';
import { ProjectFeatures } from './project-features';

const project: Project = {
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
  myRoles: ['PRODUCT_OWNER'],
  owned: false,
  team: { id: 1, name: 'Team' },
};

describe('ProjectFeatures', () => {
  let fixture: ComponentFixture<ProjectFeatures>;
  let http: HttpTestingController;
  let events: FakeEvents;
  const notify = vi.fn(() => of(undefined));
  const el = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);

  beforeEach(async () => {
    events = new FakeEvents();
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        ProjectFeatures,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideRouter([]),
        provideFakeEvents(events),
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(ProjectContext).set(project);
    fixture = TestBed.createComponent(ProjectFeatures);
    await fixture.whenStable();
  });

  afterEach(() => {
    flushComments(http);
    flushDocBacklinks(http);
    http.match(() => true).forEach((request) => request.flush([]));
    http.verify();
  });

  it('shows the features as notes and opens the details panel on click', async () => {
    http
      .expectOne('/api/v1/projects/5/features')
      .flush([feature({ id: 3, uid: 1 }), feature({ id: 4, uid: 2, name: 'Billing' })]);
    await fixture.whenStable();
    expect(el('kn-project-features-title')?.textContent).toContain('(2)');
    expect(el('kn-feature-row-1')?.querySelector('kn-feature-note')).toBeTruthy();
    el('kn-feature-row-2-open')!.click();
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/features/4').flush(feature({ id: 4, uid: 2 }));
    await fixture.whenStable();
    expect(el('kn-feature-detail')).toBeTruthy();
    expect(el('kn-project-features-create-button')).toBeTruthy();
  });

  it('switches to the list display', async () => {
    http.expectOne('/api/v1/projects/5/features').flush([feature({ id: 3, uid: 1 })]);
    await fixture.whenStable();
    el('kn-project-features-mode-list')!.click();
    await fixture.whenStable();
    expect(el('kn-feature-row-1')?.querySelector('kn-feature-note')).toBeNull();
    el('kn-project-features-mode-grid')!.click();
    await fixture.whenStable();
  });

  const rowOrder = () =>
    Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid^="kn-feature-row-"]'),
    )
      .map((row) => row.getAttribute('data-testid') ?? '')
      .filter((id) => /^kn-feature-row-\d+$/.test(id));

  async function flushThree() {
    http
      .expectOne('/api/v1/projects/5/features')
      .flush([
        feature({ id: 3, uid: 1, name: 'Beta', rank: 1, state: 'DONE' }),
        feature({ id: 4, uid: 2, name: 'Alpha', rank: 2, state: 'TODO' }),
        feature({ id: 5, uid: 3, name: 'Gamma', rank: 3, state: 'TODO' }),
      ]);
    await fixture.whenStable();
  }

  it('sorts the features and reverses the order, keeping the count in the title', async () => {
    await flushThree();
    expect(rowOrder()).toEqual(['kn-feature-row-1', 'kn-feature-row-2', 'kn-feature-row-3']);
    const page = fixture.componentInstance as unknown as {
      sort: { set(value: string): void };
    };
    page.sort.set('name');
    await fixture.whenStable();
    expect(rowOrder()).toEqual(['kn-feature-row-2', 'kn-feature-row-1', 'kn-feature-row-3']);
    el('kn-project-features-sort-direction')!.click();
    await fixture.whenStable();
    expect(rowOrder()).toEqual(['kn-feature-row-3', 'kn-feature-row-1', 'kn-feature-row-2']);
    expect(el('kn-project-features-title')?.textContent).toContain('(3)');
  });

  it('filters by state with the counts of each filter and only ranks the full rank order', async () => {
    await flushThree();
    const page = fixture.componentInstance as unknown as {
      stateFilter: { set(value: string): void };
      filterOptions(): { value: string; count?: number }[];
    };
    expect(page.filterOptions().map((option) => [option.value, option.count])).toEqual([
      ['ALL', 3],
      ['TODO', 2],
      ['IN_PROGRESS', 0],
      ['DONE', 1],
    ]);
    expect(el('kn-feature-row-1-handle')).toBeTruthy();
    page.stateFilter.set('TODO');
    await fixture.whenStable();
    expect(rowOrder()).toEqual(['kn-feature-row-2', 'kn-feature-row-3']);
    expect(el('kn-feature-row-2-handle')).toBeNull();
    page.stateFilter.set('IN_PROGRESS');
    await fixture.whenStable();
    expect(el('kn-project-features-no-match')).toBeTruthy();
    el('kn-project-features-no-match-clear-button')!.click();
    await fixture.whenStable();
    expect(rowOrder()).toHaveLength(3);
  });

  it('does not show the sort and filter toolbar without a feature', async () => {
    http.expectOne('/api/v1/projects/5/features').flush([]);
    await fixture.whenStable();
    expect(el('kn-project-features-toolbar')).toBeNull();
  });

  describe('live updates', () => {
    const featureEvent = (type: string, id: number, item: Feature | null, actorId = 2) =>
      kanopEvent<Feature>(type, { projectId: 5, id, item, actorId });

    async function emit(event: ReturnType<typeof kanopEvent>) {
      events.emit(event);
      await fixture.whenStable();
    }

    it('applies features created, ranked and deleted elsewhere, in rank order', async () => {
      await flushThree();
      await emit(featureEvent('feature.created', 6, feature({ id: 6, uid: 4, rank: 4 })));
      expect(rowOrder()).toEqual([
        'kn-feature-row-1',
        'kn-feature-row-2',
        'kn-feature-row-3',
        'kn-feature-row-4',
      ]);
      await emit(featureEvent('feature.ranked', 6, feature({ id: 6, uid: 4, rank: 0 })));
      expect(rowOrder()[0]).toBe('kn-feature-row-4');
      await emit(featureEvent('feature.deleted', 4, null));
      expect(rowOrder()).toEqual(['kn-feature-row-4', 'kn-feature-row-1', 'kn-feature-row-3']);
      expect(el('kn-project-features-title')?.textContent).toContain('(3)');
      await emit(kanopEvent('reset'));
      http.expectOne('/api/v1/projects/5/features').flush([feature({ id: 3, uid: 1 })]);
      await fixture.whenStable();
      expect(rowOrder()).toEqual(['kn-feature-row-1']);
    });

    async function openAlpha() {
      await flushThree();
      el('kn-feature-row-2-open')!.click();
      await fixture.whenStable();
      http
        .expectOne('/api/v1/projects/5/features/4')
        .flush(feature({ id: 4, uid: 2, name: 'Alpha', rank: 2 }));
      await fixture.whenStable();
      flushComments(http);
      flushDocBacklinks(http);
      http.match((r) => r.url.endsWith('/releases')).forEach((r) => r.flush([]));
      await fixture.whenStable();
    }

    const nameInput = () => el('kn-feature-detail-name-input') as HTMLInputElement;

    it('refreshes the open feature, or keeps the edits with a notice and reloads on demand', async () => {
      await openAlpha();
      await emit(featureEvent('feature.updated', 4, feature({ id: 4, uid: 2, name: 'Alpha 2' })));
      expect(el('kn-feature-detail-name')?.textContent).toBe('Alpha 2');
      expect(nameInput().value).toBe('Alpha 2');

      nameInput().value = 'My draft';
      nameInput().dispatchEvent(new Event('input'));
      await emit(featureEvent('feature.updated', 4, feature({ id: 4, uid: 2, name: 'Alpha 3' })));
      http.expectOne('/api/v1/projects/5/members').flush([]);
      await fixture.whenStable();
      expect(nameInput().value).toBe('My draft');
      expect(el('kn-feature-detail-name')?.textContent).toBe('Alpha 3');
      expect(el('kn-feature-detail-remote-change')).toBeTruthy();

      el('kn-feature-detail-remote-change-reload')!.click();
      await fixture.whenStable();
      expect(nameInput().value).toBe('Alpha 3');
      expect(el('kn-feature-detail-remote-change')).toBeNull();
    });

    it('closes the panel with a notice when the open feature is deleted elsewhere', async () => {
      await openAlpha();
      await emit(featureEvent('feature.deleted', 4, null));
      http.expectOne('/api/v1/projects/5/members').flush([]);
      await fixture.whenStable();
      expect(el('kn-feature-detail')).toBeNull();
      expect(notify).toHaveBeenCalledWith('live.deleted', { appearance: 'warning' });
    });
  });
});
