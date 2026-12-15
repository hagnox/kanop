// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../core/events/testing';
import { Activity } from '../../model/activity';
import { ItemHistory } from './item-history';

describe('ItemHistory', () => {
  let events: FakeEvents;
  const author = { id: 2, username: 'po', firstName: 'Paula', lastName: 'Owner' };
  const entry = (overrides: Partial<Activity>): Activity => ({
    id: 1,
    code: 'CREATED',
    field: null,
    oldValue: null,
    newValue: null,
    user: author,
    createdAt: '2026-11-09T10:00:00Z',
    targetType: 'STORY',
    targetId: 10,
    ...overrides,
  });

  async function configure() {
    events = new FakeEvents();
    await TestBed.configureTestingModule({
      imports: [
        ItemHistory,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              history: {
                updated: 'changed {{field}}',
                state: 'from {{from}} to {{to}}',
                cause: { FORGE_REVIEW_MERGED: 'Automatic: review merged, {{label}}' },
              },
              backlog: { state: { SUGGESTED: 'Suggested', ACCEPTED: 'Accepted' } },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideFakeEvents(events),
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ItemHistory);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('target', { type: 'STORY', id: 10 });
    await fixture.whenStable();
    return fixture;
  }

  const ids = (root: HTMLElement) =>
    Array.from(root.querySelectorAll('[data-testid="kn-item-history-text"]'), (element) =>
      element.textContent?.replace(/\s+/g, ' ').trim(),
    );

  it('lists field changes with old and new values and translated states', async () => {
    const fixture = await configure();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/projects/5/stories/10/activities')
      .flush([
        entry({
          id: 3,
          code: 'STATE',
          field: 'state',
          oldValue: 'SUGGESTED',
          newValue: 'ACCEPTED',
        }),
        entry({ id: 2, code: 'UPDATED', field: 'name', oldValue: 'Login', newValue: 'Login page' }),
        entry({ id: 1 }),
      ]);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const texts = Array.from(
      root.querySelectorAll('[data-testid="kn-item-history-text"]'),
      (element) => element.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(texts[0]).toBe('from Suggested to Accepted');
    expect(texts[1]).toContain('Login → Login page');
    expect(root.textContent).toContain('Paula Owner');
  });

  it('shows why a state changed when a forge event or a sprint moved the item', async () => {
    const fixture = await configure();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/projects/5/stories/10/activities')
      .flush([
        entry({
          id: 4,
          code: 'STATE',
          field: 'state',
          oldValue: 'SUGGESTED',
          newValue: 'ACCEPTED',
          cause: { kind: 'FORGE_REVIEW_MERGED', label: 'octo-org/backend #12' },
        }),
        entry({
          id: 3,
          code: 'STATE',
          field: 'state',
          oldValue: 'ACCEPTED',
          newValue: 'SUGGESTED',
        }),
      ]);
    await fixture.whenStable();
    const causes = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        '[data-testid="kn-item-history-cause"]',
      ),
      (element) => element.textContent?.trim(),
    );
    expect(causes).toEqual(['Automatic: review merged, octo-org/backend #12']);
  });

  it('adds the new entries of this item on top, whoever made the change', async () => {
    const fixture = await configure();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/projects/5/stories/10/activities').flush([entry({ id: 1 })]);
    await fixture.whenStable();
    const added = entry({ id: 7, code: 'UPDATED', field: 'name', oldValue: 'A', newValue: 'B' });
    events.emit(kanopEvent<Activity>('activity.created', { projectId: 5, id: 7, item: added }));
    const other = entry({ id: 8, code: 'UPDATED', field: 'name', targetId: 11 });
    events.emit(kanopEvent<Activity>('activity.created', { projectId: 5, id: 8, item: other }));
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(ids(root)).toHaveLength(2);
    expect(ids(root)[0]).toContain('A → B');

    events.emit(kanopEvent('reset'));
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/stories/10/activities').flush([entry({ id: 1 })]);
    await fixture.whenStable();
    expect(ids(root)).toHaveLength(1);
    http.verify();
  });
});
