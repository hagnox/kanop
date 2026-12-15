// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../core/events/testing';
import { AcceptanceTest, StoryState } from '../../../model/backlog';
import { AcceptanceTests } from './acceptance-tests';

const base = '/api/v1/projects/5/stories/10/acceptance-tests';

function test(overrides: Partial<AcceptanceTest> = {}): AcceptanceTest {
  return {
    id: 1,
    uid: 1,
    storyId: 10,
    name: 'Can log in',
    description: null,
    state: 'TO_CHECK',
    rank: 1,
    creator: null,
    ...overrides,
  };
}

describe('AcceptanceTests', () => {
  let fixture: ComponentFixture<AcceptanceTests>;
  let http: HttpTestingController;
  let events: FakeEvents;
  const notify = vi.fn((..._args: unknown[]) => of(undefined));

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  async function render(
    tests: AcceptanceTest[],
    canManage: boolean,
    state: StoryState = 'ACCEPTED',
  ) {
    fixture = TestBed.createComponent(AcceptanceTests);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('storyId', 10);
    fixture.componentRef.setInput('storyState', state);
    fixture.componentRef.setInput('canManage', canManage);
    await fixture.whenStable();
    http.expectOne(base).flush(tests);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    events = new FakeEvents();
    notify.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        AcceptanceTests,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFakeEvents(events),
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists tests with edit controls for writers', async () => {
    await render([test(), test({ id: 2, uid: 2, name: 'Bad password', state: 'FAILED' })], true);
    expect(query('kn-acceptance-test-row-1')).toBeTruthy();
    expect(query('kn-acceptance-tests-add-button')).toBeTruthy();
    expect(query('kn-acceptance-test-delete-2')).toBeTruthy();
    expect((query('kn-acceptance-test-up-1') as HTMLButtonElement).disabled).toBe(true);
  });

  it('labels the state icon of each row', async () => {
    await render([test({ state: 'FAILED' })], true);
    const icon = query('kn-acceptance-test-icon-1');
    expect(icon?.getAttribute('aria-label')).toBe('backlog.testState.FAILED');
    expect(icon?.getAttribute('role')).toBe('img');
  });

  it('is read only without write permission', async () => {
    await render([test()], false);
    expect(query('kn-acceptance-tests-add-button')).toBeNull();
    expect(query('kn-acceptance-test-delete-1')).toBeNull();
    expect(query('kn-acceptance-test-state-badge')).toBeTruthy();
  });

  it('blocks adding tests on a done story', async () => {
    await render([], true, 'DONE');
    expect(query('kn-acceptance-tests-add-button')).toBeNull();
    expect(query('kn-acceptance-tests-empty')).toBeTruthy();
  });

  it('creates a test through the inline form', async () => {
    await render([], true);
    (query('kn-acceptance-tests-add-button') as HTMLButtonElement).click();
    await fixture.whenStable();
    const input = query('kn-acceptance-tests-name-input') as HTMLInputElement;
    input.value = 'New test';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    (query('kn-acceptance-tests-save-button') as HTMLButtonElement).click();
    await fixture.whenStable();
    const req = http.expectOne(base);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'New test', description: '' });
    req.flush(test({ name: 'New test' }));
    await fixture.whenStable();
    expect(query('kn-acceptance-test-row-1')).toBeTruthy();
  });

  it('shows an error state with retry', async () => {
    fixture = TestBed.createComponent(AcceptanceTests);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('storyId', 10);
    fixture.componentRef.setInput('storyState', 'ACCEPTED');
    await fixture.whenStable();
    http.expectOne(base).flush({}, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(query('kn-acceptance-tests-error')).toBeTruthy();
    (query('kn-acceptance-tests-retry-button') as HTMLButtonElement).click();
    http.expectOne(base).flush([]);
  });

  describe('changes made elsewhere', () => {
    const testEvent = (type: string, id: number, item: AcceptanceTest | null) =>
      kanopEvent<AcceptanceTest>(type, { projectId: 5, id, item, actorId: 3 });
    const rows = () =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '[data-testid^="kn-acceptance-test-row-"]',
        ),
        (row) => row.dataset['testid'],
      );

    async function emit(event: ReturnType<typeof kanopEvent>) {
      events.emit(event);
      await fixture.whenStable();
    }

    it('adds, ranks and removes the tests of this story', async () => {
      await render([test()], true);
      await emit(testEvent('acceptanceTest.created', 2, test({ id: 2, uid: 2, rank: 2 })));
      await emit(
        testEvent('acceptanceTest.created', 3, test({ id: 3, uid: 3, storyId: 11, rank: 3 })),
      );
      expect(rows()).toEqual(['kn-acceptance-test-row-1', 'kn-acceptance-test-row-2']);
      await emit(testEvent('acceptanceTest.ranked', 2, test({ id: 2, uid: 2, rank: 0 })));
      expect(rows()).toEqual(['kn-acceptance-test-row-2', 'kn-acceptance-test-row-1']);
      await emit(testEvent('acceptanceTest.deleted', 1, null));
      expect(rows()).toEqual(['kn-acceptance-test-row-2']);
      await emit(kanopEvent('reset'));
      http.expectOne(base).flush([test()]);
      await fixture.whenStable();
      expect(rows()).toEqual(['kn-acceptance-test-row-1']);
    });

    it('ends an edit with a notice when the test is deleted elsewhere', async () => {
      await render([test()], true);
      (fixture.componentInstance as unknown as { startEdit(t: AcceptanceTest): void }).startEdit(
        test(),
      );
      await fixture.whenStable();
      expect(query('kn-acceptance-tests-form')).toBeTruthy();
      await emit(testEvent('acceptanceTest.deleted', 1, null));
      expect(query('kn-acceptance-tests-form')).toBeNull();
      expect(notify).toHaveBeenCalledWith('live.deleted', { appearance: 'warning' });
    });
  });
});
