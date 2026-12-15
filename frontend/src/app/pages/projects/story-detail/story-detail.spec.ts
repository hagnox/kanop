// SPDX-License-Identifier: AGPL-3.0-only
import { FormControl, FormGroup } from '@angular/forms';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  TuiDialogService,
  TuiNotificationService,
  provideTaiga,
  tuiButtonOptionsProvider,
} from '@taiga-ui/core';
import { of } from 'rxjs';
import type { MockInstance } from 'vitest';
import { story, storyTemplate, task } from '../../../core/backlog/testing';
import { Auth } from '../../../core/auth/auth';
import { ProjectContext } from '../../../core/project/project-context';
import { Story } from '../../../model/backlog';
import { Project, ProjectRole } from '../../../model/project';
import { StoryMenu } from '../../../core/backlog/story-actions';
import { StoryDetail, storyWorkflowSteps } from './story-detail';
import { flushComments } from '../../../core/comments/testing';
import { flushDocBacklinks } from '../../../core/docs/testing';
import { flushFollowers } from '../../../core/followers/testing';
import { mountPortals, settlePortals } from '../../../core/testing-root';
import { flushRepositories, repository, storyBranch } from '../../../core/scm/testing';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../core/events/testing';
import { Member } from '../../../model/project';

const user = { id: 1, username: 'u', email: 'u@x.io', firstName: 'U', lastName: 'U', admin: false };

function project(roles: ProjectRole[], overrides: Partial<Project> = {}): Project {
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
    ...overrides,
  };
}

describe('StoryDetail', () => {
  let fixture: ComponentFixture<StoryDetail>;
  let http: HttpTestingController;
  let context: ProjectContext;
  let events: FakeEvents;

  beforeEach(async () => {
    events = new FakeEvents();
    await TestBed.configureTestingModule({
      imports: [
        StoryDetail,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        tuiButtonOptionsProvider({ appearance: 'secondary', size: 's' }),
        provideFakeEvents(events),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    context = TestBed.inject(ProjectContext);
    TestBed.inject(Auth).me.set(user);
  });

  afterEach(() => {
    flushComments(http);
    flushDocBacklinks(http);
    flushFollowers(http);
    flushRepositories(http);
    http.verify();
  });

  async function open(roles: ProjectRole[], data: Story, overrides: Partial<Project> = {}) {
    context.set(project(roles, overrides));
    fixture = TestBed.createComponent(StoryDetail);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('storyId', data.id);
    fixture.componentRef.setInput('pkey', 'KAN');
    await fixture.whenStable();
    http.expectOne(`/api/v1/projects/5/stories/${data.id}`).flush(data);
    await fixture.whenStable();
    http.expectOne(`/api/v1/projects/5/stories/${data.id}/acceptance-tests`).flush([]);
    await fixture.whenStable();
  }

  const menuActions = (): string[] =>
    (fixture.componentInstance as unknown as { menu(): StoryMenu }).menu().menu;
  const primaryAction = (): string | null =>
    (fixture.componentInstance as unknown as { menu(): StoryMenu }).menu().primary;

  /** Opens the shortcut menu (a portal) and returns the entry, or null when it is missing. */
  async function menuItem(testid: string): Promise<HTMLElement | null> {
    mountPortals();
    const root = fixture.nativeElement as HTMLElement;
    // The portal root takes the document: put the panel back so it can hold the focus.
    document.body.appendChild(root);
    root.querySelector<HTMLElement>('[data-testid="kn-story-detail-actions-menu"]')!.click();
    await settlePortals();
    return document.querySelector<HTMLElement>(`[data-testid="${testid}"]`);
  }

  const text = (testid: string): string =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`)
      ?.textContent ?? '';
  const has = (testid: string): boolean =>
    !!(fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  it('shows accept, delete and save to the product owner on a suggested story', async () => {
    await open(['PRODUCT_OWNER'], story({ state: 'SUGGESTED' }));
    expect(has('kn-story-detail-accept-button')).toBe(true);
    expect(has('kn-story-detail-actions-menu')).toBe(true);
    expect(has('kn-story-detail-save-button')).toBe(true);
    expect(has('kn-story-detail-return-button')).toBe(false);
    expect(has('kn-story-detail-estimate')).toBe(false);
  });

  it('shortcuts Estimate on an accepted story, return to sandbox and delete last in the menu', async () => {
    await open(['PRODUCT_OWNER'], story({ state: 'ACCEPTED' }));
    expect(primaryAction()).toBe('estimate');
    expect(has('kn-story-detail-estimate-action-button')).toBe(true);
    expect(menuActions()).toEqual([
      'moveToTop',
      'split',
      'copy',
      'copyPermalink',
      'returnToSandbox',
      'generateTasks',
      'delete',
    ]);
    expect(has('kn-story-detail-estimate')).toBe(true);
    expect(has('kn-story-detail-effort-select')).toBe(true);
    expect(has('kn-story-detail-accept-button')).toBe(false);
  });

  it('opens the effort list from the Estimate shortcut, on the Details tab', async () => {
    await open(['SCRUM_MASTER', 'PRODUCT_OWNER'], story({ id: 1, state: 'ACCEPTED' }));
    fixture.componentInstance.tab.set('comments');
    mountPortals();
    document.body.appendChild(fixture.nativeElement);
    const root = fixture.nativeElement as HTMLElement;
    root
      .querySelector<HTMLElement>('[data-testid="kn-story-detail-estimate-action-button"]')!
      .click();
    await fixture.whenStable();
    expect(fixture.componentInstance.tab()).toBe('details');
    expect(document.activeElement?.getAttribute('data-testid')).toBe(
      'kn-story-detail-effort-select',
    );
    expect((fixture.componentInstance as unknown as { effortOpen(): boolean }).effortOpen()).toBe(
      true,
    );
    root.remove();
  });

  it('has no Estimate button beside the effort: picking it is enough', async () => {
    await open(['PRODUCT_OWNER'], story({ state: 'ESTIMATED', effort: 3 }));
    expect(has('kn-story-detail-estimate')).toBe(true);
    expect(has('kn-story-detail-estimate-button')).toBe(false);
  });

  it('uses a free number input for the INTEGER planning poker', async () => {
    await open(['TEAM_MEMBER'], story({ state: 'ESTIMATED', effort: 4 }), {
      planningPoker: 'INTEGER',
    });
    expect(has('kn-story-detail-effort-input')).toBe(true);
    expect(has('kn-story-detail-clear-estimate-button')).toBe(true);
    expect(has('kn-story-detail-accept-button')).toBe(false);
    expect(has('kn-story-detail-save-button')).toBe(false);
  });

  it('closes on Escape, except when the key closes an open dropdown', async () => {
    await open(['PRODUCT_OWNER'], story({ state: 'SUGGESTED' }));
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    const root = fixture.nativeElement as HTMLElement;
    const type = root.querySelector<HTMLElement>('[data-testid="kn-story-detail-type-select"]')!;
    type.setAttribute('aria-expanded', 'true');
    type.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(closed).toBe(0);
    type.removeAttribute('aria-expanded');
    const closing = document.createElement('tui-dropdown');
    document.body.append(closing);
    type.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(closed).toBe(0);
    closing.remove();
    type.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(closed).toBe(1);
  });

  it('asks before discarding unsaved edits and closes right away when clean', async () => {
    await open(['PRODUCT_OWNER'], story({ state: 'SUGGESTED' }));
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    const dialogs = TestBed.inject(TuiDialogService);
    const answer = vi.spyOn(dialogs, 'open').mockReturnValue(of(false));
    const root = fixture.nativeElement as HTMLElement;
    const escape = () =>
      root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(fixture.componentInstance.canClose()).toBe(true);
    escape();
    expect(answer).not.toHaveBeenCalled();
    expect(closed).toBe(1);

    const name = root.querySelector<HTMLTextAreaElement>(
      '[data-testid="kn-story-detail-name-input"]',
    )!;
    name.value = 'Changed';
    name.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.canClose()).toBe(false);
    escape();
    expect(answer).toHaveBeenCalledTimes(1);
    expect(answer.mock.calls[0][1]).toMatchObject({ data: { no: 'common.keepEditing' } });
    expect(closed).toBe(1);

    answer.mockReturnValue(of(true));
    root.querySelector<HTMLElement>('[data-testid="kn-story-detail-close-button"]')!.click();
    expect(answer).toHaveBeenCalledTimes(2);
    expect(closed).toBe(2);
  });

  it('is read only for a stakeholder', async () => {
    await open(['STAKEHOLDER'], story({ state: 'ACCEPTED', origin: 'Support' }), {
      privateProject: true,
    });
    expect(has('kn-story-detail-readonly')).toBe(true);
    expect(text('kn-story-detail-readonly')).toContain('backlog.detail.readOnly');
    expect(has('kn-story-detail-description-input')).toBe(false);
    expect(has('kn-story-detail-notes-input')).toBe(false);
    expect(has('kn-story-detail-feature-select')).toBe(false);
    expect(has('kn-story-detail-depends-select')).toBe(false);
    expect(has('kn-story-detail-version-input')).toBe(false);
    const type = (fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="kn-story-detail-type-select"]')!
      .closest('tui-textfield')!;
    expect(type.getAttribute('data-mode')).toContain('readonly');
    expect(type.hasAttribute('data-icon-end')).toBe(true);
    const root = fixture.nativeElement as HTMLElement;
    const name = root.querySelector<HTMLTextAreaElement>(
      '[data-testid="kn-story-detail-name-input"]',
    )!;
    expect(name.readOnly).toBe(true);
    expect(name.disabled).toBe(false);
    expect(
      root.querySelector<HTMLInputElement>('[data-testid="kn-story-detail-origin-input"]')!
        .readOnly,
    ).toBe(true);
    expect(root.querySelector('[data-testid="kn-story-detail-readonly"]')?.tagName).toBe('OUTPUT');
    expect(has('kn-story-detail-save-button')).toBe(false);
    expect(has('kn-story-detail-estimate')).toBe(false);
    expect(has('kn-acceptance-tests-add-button')).toBe(false);
  });

  it('hides every action on an archived project', async () => {
    await open(['PRODUCT_OWNER'], story({ state: 'SUGGESTED' }), { archived: true, owned: true });
    expect(has('kn-story-detail-accept-button')).toBe(false);
    expect(primaryAction()).toBe('copyPermalink');
    expect(menuActions()).toEqual([]);
    expect(has('kn-story-detail-save-button')).toBe(false);
    expect(text('kn-story-detail-readonly')).toContain('common.archivedReadOnly');
  });

  it('says a done story can no longer be edited', async () => {
    await open(['PRODUCT_OWNER'], story({ state: 'DONE' }));
    expect(text('kn-story-detail-readonly')).toContain('backlog.detail.readOnlyDone');
  });

  it('moves focus to the next workflow button after accepting', async () => {
    vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(of(undefined));
    await open(['PRODUCT_OWNER'], story({ id: 1, state: 'SUGGESTED' }));
    document.body.appendChild(fixture.nativeElement);
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLElement>('[data-testid="kn-story-detail-accept-button"]')!.click();
    http
      .expectOne('/api/v1/projects/5/stories/1/accept')
      .flush(story({ id: 1, state: 'ACCEPTED' }));
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement?.getAttribute('data-testid')).toBe(
      'kn-story-detail-estimate-action-button',
    );
    root.remove();
  });

  it('stays editable for an admin on an archived project', async () => {
    TestBed.inject(Auth).me.set({ ...user, admin: true });
    await open(['PRODUCT_OWNER'], story({ state: 'SUGGESTED' }), { archived: true });
    expect(has('kn-story-detail-save-button')).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(
        '[data-testid="kn-story-detail-name-input"]',
      )?.readOnly,
    ).toBe(false);
  });

  it('shows the key and name in the header and saves from the sticky footer', async () => {
    await open(['PRODUCT_OWNER'], story({ id: 10, uid: 3, name: 'Upload', state: 'SUGGESTED' }));
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="kn-story-detail-uid"]')?.textContent).toContain(
      'KAN-3',
    );
    expect(root.querySelector('[data-testid="kn-story-detail-name"]')?.textContent).toContain(
      'Upload',
    );
    const save = root.querySelector<HTMLButtonElement>(
      '[data-testid="kn-story-detail-save-button"]',
    )!;
    expect(save.closest('form')).toBeNull();
    expect(save.getAttribute('form')).toBe('kn-story-detail-form');
    const name = root.querySelector<HTMLTextAreaElement>(
      '[data-testid="kn-story-detail-name-input"]',
    )!;
    expect(name.tagName).toBe('TEXTAREA');
    const notify = vi
      .spyOn(TestBed.inject(TuiNotificationService), 'open')
      .mockReturnValue(of(undefined) as never);
    name.value = 'Upload files';
    name.dispatchEvent(new Event('input'));
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    const request = http.expectOne('/api/v1/projects/5/stories/10');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.name).toBe('Upload files');
    request.flush(story({ id: 10, uid: 3, name: 'Upload files', state: 'SUGGESTED' }));
    await fixture.whenStable();
    expect(notify).toHaveBeenCalled();
  });

  it('picks, keeps and clears the colour of the story', async () => {
    await open(
      ['PRODUCT_OWNER'],
      story({ id: 10, uid: 3, name: 'Upload', state: 'SUGGESTED', color: '#3b82f6' }),
    );
    const root = fixture.nativeElement as HTMLElement;
    const swatch = (name: string) =>
      root.querySelector<HTMLInputElement>(`[data-testid="kn-story-detail-color-swatch-${name}"]`)!;
    expect(swatch('blue').checked).toBe(true);
    vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(
      of(undefined) as never,
    );
    root.querySelector<HTMLElement>('[data-testid="kn-story-detail-color-swatch-green"]')!.click();
    await fixture.whenStable();
    root.querySelector<HTMLButtonElement>('[data-testid="kn-story-detail-save-button"]')!.click();
    await fixture.whenStable();
    let request = http.expectOne('/api/v1/projects/5/stories/10');
    expect(request.request.body.color).toBe('#22c55e');
    request.flush(story({ id: 10, uid: 3, name: 'Upload', state: 'SUGGESTED', color: '#22c55e' }));
    await fixture.whenStable();

    swatch('none').click();
    await fixture.whenStable();
    root.querySelector<HTMLButtonElement>('[data-testid="kn-story-detail-save-button"]')!.click();
    await fixture.whenStable();
    request = http.expectOne('/api/v1/projects/5/stories/10');
    expect(request.request.body.color).toBe('');
    request.flush(story({ id: 10, uid: 3, name: 'Upload', state: 'SUGGESTED', color: null }));
  });

  describe('estimating from the effort field', () => {
    type Detail = {
      story(): Story | null;
      effortDraft: { (): number | null; set(v: number | null): void };
      estimate(effort: number | null): void;
      commitEffort(event?: Event): void;
      form: FormGroup<{ name: FormControl<string> }>;
    };
    const detail = () => fixture.componentInstance as unknown as Detail;
    const accepted = () => story({ id: 10, uid: 3, name: 'Upload', state: 'ACCEPTED' });

    async function openWithNotices(data = accepted()): Promise<ReturnType<typeof vi.fn>> {
      await open(['PRODUCT_OWNER'], data, { planningPoker: 'INTEGER' });
      return vi
        .spyOn(TestBed.inject(TuiNotificationService), 'open')
        .mockReturnValue(of(undefined) as never) as unknown as ReturnType<typeof vi.fn>;
    }

    it('saves a picked effort at once and says the story is estimated', async () => {
      const notify = await openWithNotices();
      detail().estimate(5);
      const request = http.expectOne('/api/v1/projects/5/stories/10/estimate');
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ effort: 5 });
      request.flush(story({ id: 10, uid: 3, name: 'Upload', state: 'ESTIMATED', effort: 5 }));
      await fixture.whenStable();
      expect(notify).toHaveBeenCalledWith('backlog.detail.estimatedAsOther', expect.anything());
      expect(detail().story()?.state).toBe('ESTIMATED');
      expect(detail().effortDraft()).toBe(5);
    });

    it('keeps the fields being edited when the effort is saved', async () => {
      await openWithNotices();
      detail().form.controls.name.setValue('Upload files');
      detail().form.markAsDirty();
      detail().estimate(3);
      http
        .expectOne('/api/v1/projects/5/stories/10/estimate')
        .flush(story({ id: 10, uid: 3, name: 'Upload', state: 'ESTIMATED', effort: 3 }));
      await fixture.whenStable();
      expect(detail().form.controls.name.value).toBe('Upload files');
      expect(detail().story()?.effort).toBe(3);
    });

    it('puts the saved effort back in the field when the estimate fails', async () => {
      const notify = await openWithNotices();
      detail().estimate(5);
      http
        .expectOne('/api/v1/projects/5/stories/10/estimate')
        .flush({ code: 'STORY_STATE_INVALID' }, { status: 409, statusText: 'Conflict' });
      await fixture.whenStable();
      expect(notify).toHaveBeenCalledWith(expect.anything(), { appearance: 'negative' });
      expect(detail().story()?.state).toBe('ACCEPTED');
      expect(detail().effortDraft()).toBeNull();
    });

    it('saves a typed effort when it is committed, and an emptied one restores the estimate', async () => {
      await openWithNotices(story({ id: 10, uid: 3, state: 'ESTIMATED', effort: 3 }));
      detail().effortDraft.set(null);
      detail().commitEffort();
      http.expectNone('/api/v1/projects/5/stories/10/estimate');
      expect(detail().effortDraft()).toBe(3);
      detail().effortDraft.set(8);
      detail().commitEffort();
      expect(http.expectOne('/api/v1/projects/5/stories/10/estimate').request.body).toEqual({
        effort: 8,
      });
    });

    it('sends a typed effort once when Enter is followed by the change event', async () => {
      await openWithNotices();
      detail().effortDraft.set(8);
      const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
      detail().commitEffort(enter);
      detail().commitEffort();
      expect(enter.defaultPrevented).toBe(true);
      http.expectOne('/api/v1/projects/5/stories/10/estimate');
    });

    it('Save sends the story fields only', async () => {
      const data = accepted();
      const notify = await openWithNotices(data);
      detail().effortDraft.set(5);
      await fixture.whenStable();
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('[data-testid="kn-story-detail-save-button"]')!
        .click();
      await fixture.whenStable();
      http.expectOne('/api/v1/projects/5/stories/10').flush(data);
      await fixture.whenStable();
      http.expectNone('/api/v1/projects/5/stories/10/estimate');
      expect(notify).toHaveBeenCalledWith('backlog.detail.saved', expect.anything());
      expect(detail().effortDraft()).toBe(5);
    });

    it('asks before closing with a typed effort, as with the other fields', async () => {
      await open(['PRODUCT_OWNER'], story({ id: 10, state: 'ACCEPTED' }));
      expect(fixture.componentInstance.canClose()).toBe(true);
      detail().effortDraft.set(5);
      expect(fixture.componentInstance.canClose()).toBe(false);
    });
  });

  it('shows the colour read only to a stakeholder, and nothing without one', async () => {
    await open(['STAKEHOLDER'], story({ state: 'ACCEPTED', color: '#22c55e' }), {
      privateProject: true,
    });
    expect(has('kn-story-detail-color-palette')).toBe(false);
    const value = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '[data-testid="kn-story-detail-color-value"]',
    )!;
    expect(value.readOnly).toBe(true);
    expect(value.value).toBe('#22c55e');
    expect(has('kn-own-color-mark')).toBe(true);
  });

  it('puts the key on the action row above the name heading, the workflow bar below and primary commit buttons', async () => {
    await open(['PRODUCT_OWNER'], story({ id: 10, uid: 3, name: 'Upload', state: 'SUGGESTED' }));
    const root = fixture.nativeElement as HTMLElement;
    const heading = root.querySelector('h2')!;
    expect(heading.textContent?.trim()).toBe('Upload');
    const head = heading.closest('header')!;
    expect(head.querySelector('[data-testid="kn-story-detail-uid"]')?.textContent).toContain(
      'KAN-3',
    );
    expect(head.querySelector('[data-testid="kn-story-detail-workflow"]')).toBeTruthy();
    expect(heading.querySelector('[data-testid="kn-story-detail-state"]')).toBeNull();
    expect(root.querySelector('kn-workflow-bar[data-testid="kn-story-detail-state"]')).toBeTruthy();
    for (const id of ['kn-story-detail-save-button', 'kn-story-detail-accept-button']) {
      expect(root.querySelector(`[data-testid="${id}"]`)?.getAttribute('data-appearance')).toBe(
        'primary',
      );
    }
  });

  it('takes focus when opened and gives it back to the trigger when closed', async () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    await open(['PRODUCT_OWNER'], story({ state: 'SUGGESTED' }));
    const detail = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '[data-testid="kn-story-detail"]',
    )!;
    expect(detail.contains(document.activeElement)).toBe(true);
    fixture.destroy();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('focuses the story row carrying the trigger test id when the trigger row was replaced', async () => {
    const trigger = document.createElement('button');
    trigger.dataset['testid'] = 'kn-story-row-7-open';
    document.body.appendChild(trigger);
    trigger.focus();
    await open(['PRODUCT_OWNER'], story({ state: 'SUGGESTED' }));
    trigger.remove();
    const moved = document.createElement('button');
    moved.dataset['testid'] = 'kn-story-row-7-open';
    document.body.appendChild(moved);
    fixture.destroy();
    expect(document.activeElement).toBe(moved);
    moved.remove();
  });

  it('gives the shortcut action an icon and highlights the current workflow step', async () => {
    await open(['PRODUCT_OWNER'], story({ state: 'SUGGESTED' }));
    const root = fixture.nativeElement as HTMLElement;
    expect(
      root
        .querySelector('[data-testid="kn-story-detail-accept-button"]')
        ?.getAttribute('data-icon-start'),
    ).toBeTruthy();
    expect(
      root
        .querySelector('[data-testid="kn-workflow-step-SUGGESTED"]')
        ?.getAttribute('aria-current'),
    ).toBe('step');
  });

  it('falls back to the return focus target when the trigger row is gone', async () => {
    const trigger = document.createElement('button');
    trigger.dataset['testid'] = 'kn-story-row-7-open';
    document.body.appendChild(trigger);
    trigger.focus();
    const tab = document.createElement('button');
    tab.dataset['testid'] = 'kn-project-backlog-view-sandbox';
    document.body.appendChild(tab);
    await open(['PRODUCT_OWNER'], story({ state: 'SUGGESTED' }));
    fixture.componentRef.setInput('returnFocus', ['kn-project-backlog-view-sandbox']);
    trigger.remove();
    fixture.destroy();
    expect(document.activeElement).toBe(tab);
    tab.remove();
  });

  function sprint(state: 'WAIT' | 'IN_PROGRESS' | 'DONE') {
    return {
      id: 8,
      releaseId: 2,
      orderNumber: 1,
      index: 1,
      startDate: '2026-01-01',
      endDate: '2026-01-14',
      state,
    };
  }

  it('returns a planned story to the backlog from the menu for a scrum master', async () => {
    const notify = vi
      .spyOn(TestBed.inject(TuiNotificationService), 'open')
      .mockReturnValue(of(undefined) as never);
    await open(['SCRUM_MASTER'], story({ id: 1, uid: 4, state: 'PLANNED', sprintId: 8 }));
    http.expectOne('/api/v1/projects/5/sprints/8').flush(sprint('WAIT'));
    await fixture.whenStable();
    let changed = 0;
    fixture.componentInstance.changed.subscribe(() => changed++);
    expect(primaryAction()).toBe('shiftToNext');
    const item = await menuItem('kn-story-detail-unplan-button');
    expect(item!.getAttribute('data-icon-start')).toBeTruthy();
    expect(item!.textContent).toContain('backlog.detail.unplan');
    item!.click();
    const request = http.expectOne('/api/v1/projects/5/stories/1/unplan');
    expect(request.request.method).toBe('POST');
    request.flush(story({ id: 1, uid: 4, state: 'ESTIMATED', sprintId: null }));
    await fixture.whenStable();
    expect(changed).toBe(1);
    expect(notify.mock.calls[0][0]).toBe('planning.story.unplanned');
    expect(menuActions()).not.toContain('unplan');
  });

  it('closes only once a running action answered, so the page hears of the change first', async () => {
    vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(
      of(undefined) as never,
    );
    await open(['SCRUM_MASTER'], story({ id: 1, uid: 4, state: 'PLANNED', sprintId: 8 }));
    http.expectOne('/api/v1/projects/5/sprints/8').flush(sprint('WAIT'));
    await fixture.whenStable();
    const events: string[] = [];
    fixture.componentInstance.changed.subscribe(() => events.push('changed'));
    fixture.componentInstance.closed.subscribe(() => events.push('closed'));
    (await menuItem('kn-story-detail-unplan-button'))!.click();
    const request = http.expectOne('/api/v1/projects/5/stories/1/unplan');
    await fixture.whenStable();

    (fixture.nativeElement as HTMLElement).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await fixture.whenStable();
    expect(events).toEqual([]);

    request.flush(story({ id: 1, uid: 4, state: 'ESTIMATED', sprintId: null }));
    await fixture.whenStable();
    expect(events).toEqual(['changed', 'closed']);
  });

  it('asks before returning a story in progress to the backlog', async () => {
    vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(
      of(undefined) as never,
    );
    const answer = vi.spyOn(TestBed.inject(TuiDialogService), 'open').mockReturnValue(of(false));
    await open(['SCRUM_MASTER'], story({ id: 1, uid: 4, state: 'IN_PROGRESS', sprintId: 8 }));
    http.expectOne('/api/v1/projects/5/sprints/8').flush(sprint('IN_PROGRESS'));
    await fixture.whenStable();
    (await menuItem('kn-story-detail-unplan-button'))!.click();
    expect(answer).toHaveBeenCalledTimes(1);
    http.expectNone('/api/v1/projects/5/stories/1/unplan');

    answer.mockReturnValue(of(true));
    (await menuItem('kn-story-detail-unplan-button'))!.click();
    http
      .expectOne('/api/v1/projects/5/stories/1/unplan')
      .flush(story({ id: 1, uid: 4, state: 'ESTIMATED', sprintId: null }));
  });

  it('does not offer to unplan without the planning right or from a done sprint', async () => {
    await open(['TEAM_MEMBER'], story({ state: 'PLANNED', sprintId: 8 }));
    http.expectOne('/api/v1/projects/5/sprints/8').flush(sprint('WAIT'));
    await fixture.whenStable();
    expect(menuActions()).not.toContain('unplan');
    expect(primaryAction()).toBe('copy');
    fixture.destroy();
    await open(['PRODUCT_OWNER'], story({ state: 'IN_PROGRESS', sprintId: 8 }));
    http.expectOne('/api/v1/projects/5/sprints/8').flush(sprint('DONE'));
    await fixture.whenStable();
    expect(menuActions()).not.toContain('unplan');
  });

  it('makes Mark as Done the shortcut of a story in progress and runs it', async () => {
    const notify = vi
      .spyOn(TestBed.inject(TuiNotificationService), 'open')
      .mockReturnValue(of(undefined) as never);
    await open(['SCRUM_MASTER'], story({ id: 1, uid: 4, state: 'IN_PROGRESS', sprintId: 8 }));
    http.expectOne('/api/v1/projects/5/sprints/8').flush(sprint('IN_PROGRESS'));
    await fixture.whenStable();
    expect(primaryAction()).toBe('done');
    expect(menuActions()).toEqual([
      'shiftToNext',
      'moveToTop',
      'copy',
      'copyPermalink',
      'unplan',
      'generateTasks',
    ]);
    expect(text('kn-story-detail-done-button')).toContain('backlog.detail.markDone');
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLElement>('[data-testid="kn-story-detail-done-button"]')!
      .click();
    http
      .expectOne({ method: 'POST', url: '/api/v1/projects/5/stories/1/done' })
      .flush(story({ id: 1, uid: 4, state: 'DONE', sprintId: 8 }));
    await fixture.whenStable();
    expect(notify.mock.calls[0][0]).toBe('planning.story.markedDone');
    expect(primaryAction()).toBe('undone');
  });

  it('confirms Mark as Done while tasks or acceptance tests are open', async () => {
    vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(
      of(undefined) as never,
    );
    const answer = vi.spyOn(TestBed.inject(TuiDialogService), 'open').mockReturnValue(of(false));
    await open(
      ['SCRUM_MASTER'],
      story({
        id: 1,
        state: 'IN_PROGRESS',
        sprintId: 8,
        taskCount: 2,
        doneTaskCount: 1,
        remainingTime: 0,
      }),
    );
    http.expectOne('/api/v1/projects/5/sprints/8').flush(sprint('IN_PROGRESS'));
    await fixture.whenStable();
    const click = () =>
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLElement>('[data-testid="kn-story-detail-done-button"]')!
        .click();
    click();
    expect(answer).toHaveBeenCalledTimes(1);
    http.expectNone('/api/v1/projects/5/stories/1/done');
    answer.mockReturnValue(of(true));
    click();
    http.expectOne('/api/v1/projects/5/stories/1/done').flush(story({ id: 1, state: 'DONE' }));
  });

  it('reopens a done story of the running sprint with Mark as In progress', async () => {
    vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(
      of(undefined) as never,
    );
    await open(['PRODUCT_OWNER'], story({ id: 1, state: 'DONE', sprintId: 8 }));
    http.expectOne('/api/v1/projects/5/sprints/8').flush(sprint('IN_PROGRESS'));
    await fixture.whenStable();
    expect(primaryAction()).toBe('undone');
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLElement>('[data-testid="kn-story-detail-undone-button"]')!
      .click();
    http
      .expectOne({ method: 'POST', url: '/api/v1/projects/5/stories/1/undone' })
      .flush(story({ id: 1, state: 'IN_PROGRESS', sprintId: 8 }));
  });

  it('moves a backlog story to the top and reads it back', async () => {
    vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(
      of(undefined) as never,
    );
    await open(['PRODUCT_OWNER'], story({ id: 1, state: 'ACCEPTED' }));
    (await menuItem('kn-story-detail-top-button'))!.click();
    const rank = http.expectOne('/api/v1/projects/5/stories/1/rank');
    expect(rank.request.body).toEqual({ rank: 1 });
    rank.flush([]);
    http.expectOne('/api/v1/projects/5/stories/1').flush(story({ id: 1, state: 'ACCEPTED' }));
  });

  it('copies the permalink of the story', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(
      of(undefined) as never,
    );
    await open(['STAKEHOLDER'], story({ id: 7, ref: 'KAN-12', state: 'ACCEPTED' }));
    expect(primaryAction()).toBe('copyPermalink');
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLElement>('[data-testid="kn-story-detail-permalink-button"]')!
      .click();
    expect(writeText).toHaveBeenCalledWith(`${location.origin}/projects/KAN/stories/12`);
  });

  it('shows Effort then Sprint, and plans the story from the sprint field', async () => {
    const notify = vi
      .spyOn(TestBed.inject(TuiNotificationService), 'open')
      .mockReturnValue(of(undefined) as never);
    await open(['PRODUCT_OWNER'], story({ id: 1, state: 'ESTIMATED', effort: 3, sprintId: null }));
    const root = fixture.nativeElement as HTMLElement;
    const cells = Array.from(
      root.querySelectorAll('[data-testid="kn-story-detail-fields"] > .cell'),
    );
    expect(cells[0].querySelector('[data-testid="kn-story-detail-effort-select"]')).toBeTruthy();
    expect(cells[1].querySelector('[data-testid="kn-story-detail-sprint-select"]')).toBeTruthy();
    expect(cells[2].querySelector('[data-testid="kn-story-detail-value-input"]')).toBeTruthy();
    const picker = fixture.componentInstance as unknown as {
      loadSprintOptions(): void;
      planIn(id: number): void;
    };
    picker.loadSprintOptions();
    http.expectOne('/api/v1/projects/5/sprints').flush([sprint('WAIT')]);
    http.expectOne('/api/v1/projects/5/releases').flush([{ id: 2, name: 'R1' }]);
    await fixture.whenStable();
    picker.planIn(8);
    const plan = http.expectOne('/api/v1/projects/5/stories/1/plan');
    expect(plan.request.body).toEqual({ sprintId: 8 });
    plan.flush(story({ id: 1, state: 'PLANNED', sprintId: 8 }));
    http.expectOne('/api/v1/projects/5/sprints/8').flush(sprint('WAIT'));
    await fixture.whenStable();
    expect(notify.mock.calls[0][0]).toBe('planning.story.planned');
  });

  it('shows the effort read-only when the story cannot be estimated', async () => {
    await open(['STAKEHOLDER'], story({ state: 'ACCEPTED', effort: 5 }));
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '[data-testid="kn-story-detail-effort-readonly"]',
    )!;
    expect(input.value).toBe('5');
    expect(has('kn-story-detail-sprint-select')).toBe(false);
    expect(has('kn-story-detail-sprint-readonly')).toBe(true);
    expect(has('kn-story-detail-sprint-hint')).toBe(false);
  });

  it('says a story is not planned in the read-only sprint field', async () => {
    await open(['TEAM_MEMBER'], story({ state: 'ESTIMATED', effort: 3 }));
    const field = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '[data-testid="kn-story-detail-sprint-readonly"]',
    )!;
    expect(field.value).toBe('backlog.detail.notPlanned');
  });

  it('shows the sprint read-only with the reason while the story is not estimated', async () => {
    await open(['PRODUCT_OWNER', 'SCRUM_MASTER'], story({ state: 'ACCEPTED' }));
    const field = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '[data-testid="kn-story-detail-sprint-readonly"]',
    )!;
    expect(field.readOnly).toBe(true);
    expect(field.closest('tui-textfield')!.hasAttribute('data-icon-end')).toBe(false);
    expect(field.getAttribute('aria-describedby')).toBe('kn-story-detail-sprint-hint');
    expect(text('kn-story-detail-sprint-hint')).toContain('backlog.detail.sprintHint.accepted');
    expect(
      field
        .closest('tui-textfield')!
        .querySelector('[data-testid="kn-story-detail-sprint-hint-icon"]'),
    ).not.toBeNull();
  });

  it('shortcuts Plan on an estimated story: the sprint list by release with states', async () => {
    await open(['SCRUM_MASTER'], story({ id: 1, state: 'ESTIMATED', effort: 3 }));
    expect(primaryAction()).toBe('plan');
    mountPortals();
    document.body.appendChild(fixture.nativeElement);
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLElement>('[data-testid="kn-story-detail-plan-button"]')!.click();
    await fixture.whenStable();
    expect(document.activeElement?.getAttribute('data-testid')).toBe(
      'kn-story-detail-sprint-select',
    );
    http
      .expectOne('/api/v1/projects/5/sprints')
      .flush([
        sprint('IN_PROGRESS'),
        { ...sprint('WAIT'), id: 9, index: 2 },
        { ...sprint('DONE'), id: 7, index: 0 },
      ]);
    http.expectOne('/api/v1/projects/5/releases').flush([{ id: 2, name: 'R1' }]);
    await fixture.whenStable();
    const view = fixture.componentInstance as unknown as {
      sprintOpen(): boolean;
      sprintGroups(): { label: string; ids: number[] }[];
    };
    expect(view.sprintOpen()).toBe(true);
    expect(view.sprintGroups()).toEqual([{ label: 'R1', ids: [8, 9] }]);
    root.remove();
  });

  it('gives the tabs and their panels the ARIA tab roles', async () => {
    await open(['PRODUCT_OWNER'], story({ state: 'SUGGESTED' }));
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const tab = root.querySelector('[data-testid="kn-story-detail-tab-details"]')!;
    expect(tab.closest('[role="tablist"]')).toBeTruthy();
    expect(tab.getAttribute('role')).toBe('tab');
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(tab.getAttribute('aria-controls')).toBe('kn-story-detail-panel-details');
    const panel = root.querySelector('#kn-story-detail-panel-details')!;
    expect(panel.getAttribute('role')).toBe('tabpanel');
    expect(panel.getAttribute('aria-label')).toBe('details.tabs.details');
    expect(
      root
        .querySelector('[data-testid="kn-story-detail-tab-tasks"]')!
        .getAttribute('aria-selected'),
    ).toBe('false');
  });

  it('counts the pages citing the story on its Documentation tab', async () => {
    await open(['STAKEHOLDER'], story({ id: 10, uid: 12, state: 'ACCEPTED' }));
    http.expectOne('/api/v1/projects/5/stories/10/doc-pages').flush([
      {
        id: 4,
        uid: 4,
        reference: 'KAN-D4',
        parentId: null,
        rank: 0,
        title: 'Release notes',
        updatedAt: '2026-11-20T10:00:00Z',
        updatedBy: null,
        projectId: 5,
        projectKey: 'KAN',
      },
    ]);
    fixture.componentInstance.tab.set('docs');
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const tab = root.querySelector('[data-testid="kn-story-detail-tab-docs"]')!;
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(tab.textContent).toContain('1');
    const panel = root.querySelector<HTMLElement>('#kn-story-detail-panel-docs')!;
    expect(panel.hidden).toBe(false);
    expect(panel.querySelector('[data-testid="kn-doc-backlink-4-link"]')?.textContent).toContain(
      'Release notes',
    );
  });

  it('neither loads the sprint nor offers sprint moves in a Kanban project', async () => {
    await open(['SCRUM_MASTER'], story({ id: 1, state: 'PLANNED', sprintId: 8 }), {
      type: 'KANBAN',
    });
    http.expectNone('/api/v1/projects/5/sprints/8');
    expect(menuActions()).not.toContain('unplan');
    expect(menuActions()).not.toContain('shiftToNext');
    expect(has('kn-story-detail-sprint-select')).toBe(false);
    expect(has('kn-story-detail-sprint-readonly')).toBe(false);
  });

  it('shows the not found state', async () => {
    context.set(project(['PRODUCT_OWNER']));
    fixture = TestBed.createComponent(StoryDetail);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('storyId', 99);
    fixture.componentRef.setInput('pkey', 'KAN');
    await fixture.whenStable();
    http
      .expectOne('/api/v1/projects/5/stories/99')
      .flush({ code: 'STORY_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(has('kn-story-detail-not-found')).toBe(true);
  });

  it('loads the development links of the story only when its Development tab opens', async () => {
    await open(['SCRUM_MASTER'], story({ id: 10, uid: 3 }));
    http.expectNone('/api/v1/projects/5/scm/stories/10/dev-links');
    fixture.componentInstance.tab.set('development');
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/scm/stories/10/dev-links').flush([]);
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/scm/settings').flush({
      prefix: null,
      effectivePrefix: 'KAN',
      storyPattern: '{prefix}-{uid}',
      taskPattern: '{prefix}-T{uid}',
      closingKeywords: [],
    });
    await fixture.whenStable();
    expect(text('kn-dev-links-empty-reference')).toContain('KAN-3');
    expect(has('kn-story-detail-tab-development')).toBe(true);
  });

  describe('create branches', () => {
    const branchesUrl = '/api/v1/projects/5/stories/10/scm/branches';
    const linksUrl = '/api/v1/projects/5/scm/stories/10/dev-links';

    async function openWithRepositories(roles: ProjectRole[], repositories = [repository()]) {
      await open(roles, story({ id: 10, state: 'ACCEPTED' }));
      flushRepositories(http, repositories);
      await fixture.whenStable();
    }

    async function showDevelopment() {
      fixture.componentInstance.tab.set('development');
      await fixture.whenStable();
      http.expectOne(linksUrl).flush([]);
      await fixture.whenStable();
    }

    it('offers the action to the team when the project has linked repositories', async () => {
      await openWithRepositories(['TEAM_MEMBER']);
      expect(menuActions()).toContain('createBranches');
      await showDevelopment();
      expect(has('kn-story-branches-create-button')).toBe(true);
    });

    it('hides it without linked repository', async () => {
      await openWithRepositories(['SCRUM_MASTER'], []);
      expect(menuActions()).not.toContain('createBranches');
      fixture.componentInstance.tab.set('development');
      await fixture.whenStable();
      http.expectOne(linksUrl).flush([]);
      http.match('/api/v1/projects/5/scm/settings').forEach((request) => request.flush(null));
      await fixture.whenStable();
      expect(has('kn-story-branches-create-button')).toBe(false);
    });

    it('never asks for the repositories of a stakeholder', async () => {
      await open(['STAKEHOLDER'], story({ id: 10, state: 'ACCEPTED' }));
      http.expectNone('/api/v1/projects/5/scm/repositories');
      expect(menuActions()).not.toContain('createBranches');
    });

    it('hides it on an archived project', async () => {
      await open(['TEAM_MEMBER'], story({ id: 10, state: 'ACCEPTED' }), { archived: true });
      expect(menuActions()).not.toContain('createBranches');
    });

    it('runs from the menu on the Development tab and refreshes the links', async () => {
      vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(
        of(undefined) as never,
      );
      await openWithRepositories(['TEAM_MEMBER']);
      const item = await menuItem('kn-story-detail-create-branches-button');
      expect(item).toBeTruthy();
      item!.click();
      await fixture.whenStable();
      await fixture.whenStable();
      expect(fixture.componentInstance.tab()).toBe('development');
      http.expectOne(linksUrl).flush([]);
      const request = http.expectOne(branchesUrl);
      expect(request.request.method).toBe('POST');
      request.flush([storyBranch()]);
      await fixture.whenStable();
      http.expectOne(linksUrl).flush([]);
      await fixture.whenStable();
      expect(has('kn-story-branch-8-status')).toBe(true);
    });
  });

  it('ends with a writable comment thread for any member, stakeholders included', async () => {
    await open(['STAKEHOLDER'], story({ id: 10, state: 'SUGGESTED' }));
    http.expectOne('/api/v1/projects/5/stories/10/comments').flush([]);
    await fixture.whenStable();
    expect(has('kn-comment-thread-input')).toBe(true);
  });

  it('shows the comments read only on an archived project and guards a typed comment', async () => {
    await open(['PRODUCT_OWNER'], story({ id: 10, state: 'SUGGESTED' }), { archived: true });
    http.expectOne('/api/v1/projects/5/stories/10/comments').flush([]);
    await fixture.whenStable();
    expect(has('kn-comment-thread-input')).toBe(false);
    expect(text('kn-comment-thread-readonly').trim()).toBe('common.archivedReadOnly');

    context.set(project(['PRODUCT_OWNER']));
    await fixture.whenStable();
    const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLTextAreaElement>(
      '[data-testid="kn-comment-thread-input"]',
    )!;
    input.value = 'Draft';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.componentInstance.canClose()).toBe(false);
  });

  it('puts the follow toggle in the header and re-reads followers and the page after a new comment', async () => {
    mountPortals();
    await open(['STAKEHOLDER'], story({ id: 10, state: 'SUGGESTED' }));
    http
      .expectOne('/api/v1/projects/5/stories/10/followers')
      .flush({ count: 0, following: false, followers: [] });
    http.expectOne('/api/v1/projects/5/stories/10/comments').flush([]);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector('header [data-testid="kn-story-follow-button"]');
    expect(button?.getAttribute('aria-pressed')).toBe('false');
    let changed = 0;
    fixture.componentInstance.changed.subscribe(() => changed++);

    const input = root.querySelector<HTMLTextAreaElement>(
      '[data-testid="kn-comment-thread-input"]',
    )!;
    input.value = 'Looks good';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    root
      .querySelector<HTMLButtonElement>('[data-testid="kn-comment-thread-submit-button"]')!
      .click();
    await fixture.whenStable();
    http.expectOne({ method: 'POST', url: '/api/v1/projects/5/stories/10/comments' }).flush({
      id: 1,
      targetType: 'STORY',
      targetId: 10,
      body: 'Looks good',
      author: { id: 1, username: 'ada', firstName: 'Ada', lastName: 'Lovelace' },
      createdAt: new Date().toISOString(),
      editedAt: null,
      canEdit: true,
      canDelete: true,
    });
    await fixture.whenStable();
    http.match('/api/v1/projects/5/stories/10/comments').forEach((r) => r.flush([]));
    await fixture.whenStable();
    http.expectOne('/api/v1/projects/5/stories/10/followers').flush({
      count: 1,
      following: true,
      followers: [{ id: 1, username: 'ada', firstName: 'Ada', lastName: 'Lovelace' }],
    });
    await fixture.whenStable();
    expect(button?.getAttribute('aria-pressed')).toBe('true');
    expect(text('kn-story-follow-count').trim()).toBe('1');
    expect(changed).toBe(1);
  });

  it('shows a read-only follower count on an archived project', async () => {
    await open(['PRODUCT_OWNER'], story({ id: 10, state: 'SUGGESTED' }), { archived: true });
    http
      .expectOne('/api/v1/projects/5/stories/10/followers')
      .flush({ count: 2, following: false, followers: [] });
    await fixture.whenStable();
    expect(has('kn-story-follow-button')).toBe(false);
    expect(text('kn-story-follow-count').trim()).toBe('2');
  });

  it('has no planned step in the workflow of a Kanban story', async () => {
    expect(storyWorkflowSteps('SCRUM').map((step) => step.state)).toContain('PLANNED');
    expect(storyWorkflowSteps('KANBAN').map((step) => step.state)).toEqual([
      'SUGGESTED',
      'ACCEPTED',
      'ESTIMATED',
      'IN_PROGRESS',
      'DONE',
    ]);
    await open(['PRODUCT_OWNER'], story({ state: 'SUGGESTED' }), { type: 'KANBAN' });
    expect(has('kn-workflow-step-PLANNED')).toBe(false);
    expect(has('kn-workflow-step-IN_PROGRESS')).toBe(true);
  });

  it('puts the business value next to the effort in a Kanban project (no sprint field)', async () => {
    await open(['PRODUCT_OWNER'], story({ state: 'SUGGESTED' }), { type: 'KANBAN' });
    const cells = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(
        '[data-testid="kn-story-detail-fields"] > .cell',
      ),
    );
    expect(cells[0].querySelector('[data-testid="kn-story-detail-effort-readonly"]')).toBeTruthy();
    expect(cells[1].querySelector('[data-testid="kn-story-detail-value-input"]')).toBeTruthy();
  });

  describe('tasks tab', () => {
    const tasksUrl = '/api/v1/projects/5/stories/10/tasks';

    async function openTasks(
      roles: ProjectRole[],
      data = story({ state: 'ACCEPTED' }),
      tasks = [task({ id: 100, uid: 4, sprintId: null })],
    ) {
      await open(roles, data);
      fixture.componentRef.setInput('tab', 'tasks');
      await fixture.whenStable();
      http.expectOne(tasksUrl).flush(tasks);
      http
        .match('/api/v1/projects/5/story-templates')
        .forEach((request) => request.flush([storyTemplate({ id: 8 })]));
      await fixture.whenStable();
    }

    it('opens a task in the panel and comes back to the story on close', async () => {
      await openTasks(['TEAM_MEMBER']);
      expect(has('kn-story-tasks-create-open')).toBe(true);
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLElement>('[data-testid="kn-story-task-4-open"]')!
        .click();
      await fixture.whenStable();
      http
        .expectOne('/api/v1/projects/5/tasks/100')
        .flush(task({ id: 100, uid: 4, sprintId: null }));
      await fixture.whenStable();
      expect(text('kn-task-detail-name')).toContain('Write tests');
      expect(has('kn-task-detail-save-button')).toBe(true);
      expect(has('kn-task-detail-take-button')).toBe(true);
      const story = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
        'kn-details-panel[data-testid="kn-story-detail"]',
      )!;
      expect(story.style.display).toBe('none');

      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLElement>('[data-testid="kn-task-detail-close-button"]')!
        .click();
      await fixture.whenStable();
      expect(has('kn-task-detail')).toBe(false);
      expect(story.style.display).toBe('');
      expect(has('kn-story-task-4')).toBe(true);
    });

    /** Delete is in the task panel's "…" menu, which opens in the Taiga portal. */
    async function deleteFromPanel(): Promise<void> {
      mountPortals();
      const root = fixture.nativeElement as HTMLElement;
      // The portal root takes the document: put the panel back so it can hold the focus.
      document.body.appendChild(root);
      root.querySelector<HTMLElement>('[data-testid="kn-task-detail-more-button"]')!.click();
      await settlePortals();
      document.querySelector<HTMLElement>('[data-testid="kn-task-detail-delete-button"]')!.click();
    }

    it('refreshes the list and the story counters after deleting the opened task', async () => {
      vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(
        of(undefined) as never,
      );
      vi.spyOn(TestBed.inject(TuiDialogService), 'open').mockReturnValue(of(true));
      await openTasks(['SCRUM_MASTER']);
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLElement>('[data-testid="kn-story-task-4-open"]')!
        .click();
      await fixture.whenStable();
      http
        .expectOne('/api/v1/projects/5/tasks/100')
        .flush(task({ id: 100, uid: 4, sprintId: null }));
      await fixture.whenStable();
      await deleteFromPanel();
      http.expectOne({ method: 'DELETE', url: '/api/v1/projects/5/tasks/100' }).flush(null);
      await fixture.whenStable();
      http.expectOne(tasksUrl).flush([]);
      http.expectOne('/api/v1/projects/5/stories/10').flush(story({ state: 'ACCEPTED' }));
      await fixture.whenStable();
      expect(has('kn-task-detail')).toBe(false);
      expect(has('kn-story-tasks-empty')).toBe(true);
    });

    it('focuses the next task link once the list is reloaded after a delete', async () => {
      vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(
        of(undefined) as never,
      );
      vi.spyOn(TestBed.inject(TuiDialogService), 'open').mockReturnValue(of(true));
      const first = task({ id: 100, uid: 4, sprintId: null });
      const second = task({ id: 101, uid: 5, sprintId: null });
      await openTasks(['SCRUM_MASTER'], story({ state: 'ACCEPTED' }), [first, second]);
      // The details panel only takes the focus when it is in the document.
      document.body.appendChild(fixture.nativeElement as HTMLElement);
      const root = fixture.nativeElement as HTMLElement;
      root.querySelector<HTMLElement>('[data-testid="kn-story-task-4-open"]')!.click();
      await fixture.whenStable();
      http.expectOne('/api/v1/projects/5/tasks/100').flush(first);
      await fixture.whenStable();
      await deleteFromPanel();
      http.expectOne({ method: 'DELETE', url: '/api/v1/projects/5/tasks/100' }).flush(null);
      await fixture.whenStable();
      http.expectOne(tasksUrl).flush([second]);
      http.expectOne('/api/v1/projects/5/stories/10').flush(story({ state: 'ACCEPTED' }));
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(document.activeElement?.getAttribute('data-testid')).toBe('kn-story-task-5-open');
    });

    it('offers "Generate tasks" in the story menu, which lands on the template picker', async () => {
      await open(['TEAM_MEMBER'], story({ state: 'ACCEPTED' }));
      mountPortals();
      const root = fixture.nativeElement as HTMLElement;
      // The portal root takes the document: put the panel back so it can hold the focus.
      document.body.appendChild(root);
      root.querySelector<HTMLElement>('[data-testid="kn-story-detail-actions-menu"]')!.click();
      await settlePortals();
      const item = document.querySelector<HTMLElement>(
        '[data-testid="kn-story-detail-generate-tasks-button"]',
      );
      expect(item).toBeTruthy();
      item!.click();
      await fixture.whenStable();
      http.expectOne(tasksUrl).flush([]);
      http.expectOne('/api/v1/projects/5/story-templates').flush([storyTemplate({ id: 8 })]);
      await fixture.whenStable();
      await fixture.whenStable();
      expect(fixture.componentInstance.tab()).toBe('tasks');
      expect(document.activeElement?.getAttribute('data-testid')).toBe(
        'kn-story-tasks-generate-select',
      );
    });

    it('offers no task creation to a stakeholder', async () => {
      await open(['STAKEHOLDER'], story({ state: 'ACCEPTED' }));
      fixture.componentRef.setInput('tab', 'tasks');
      await fixture.whenStable();
      http.expectOne(tasksUrl).flush([]);
      await fixture.whenStable();
      expect(has('kn-story-tasks-create-open')).toBe(false);
      expect(has('kn-story-detail-generate-tasks-button')).toBe(false);
    });
  });

  describe('changes made elsewhere', () => {
    const alice: Member = {
      user: { id: 2, username: 'alice', firstName: 'Alice', lastName: 'Doe' },
      roles: ['PRODUCT_OWNER'],
      source: null,
      teamRole: null,
      owner: false,
    };
    let notify: MockInstance;
    const root = () => fixture.nativeElement as HTMLElement;
    const nameInput = () =>
      root().querySelector<HTMLTextAreaElement>('[data-testid="kn-story-detail-name-input"]')!;

    async function changed(item: Story, type = 'story.updated') {
      events.emit(kanopEvent<Story>(type, { projectId: 5, id: item.id, item, actorId: 2 }));
      await fixture.whenStable();
    }

    async function type(value: string) {
      nameInput().value = value;
      nameInput().dispatchEvent(new Event('input'));
      await fixture.whenStable();
    }

    function flushMembers() {
      http.expectOne('/api/v1/projects/5/members').flush([alice]);
    }

    beforeEach(() => {
      notify = vi
        .spyOn(TestBed.inject(TuiNotificationService), 'open')
        .mockReturnValue(of(undefined) as never);
    });

    it('refreshes the story and its form while the form is clean', async () => {
      await open(['PRODUCT_OWNER'], story());
      await changed(story({ name: 'Renamed', taskCount: 2 }));
      expect(text('kn-story-detail-name')).toBe('Renamed');
      expect(nameInput().value).toBe('Renamed');
      expect(has('kn-story-detail-remote-change')).toBe(false);
    });

    it('keeps the typed text, names the author and reloads on demand', async () => {
      await open(['PRODUCT_OWNER'], story());
      await type('My draft');
      await changed(story({ name: 'Their name' }));
      flushMembers();
      await fixture.whenStable();
      expect(nameInput().value).toBe('My draft');
      expect(text('kn-story-detail-name')).toBe('Their name');
      expect(text('kn-story-detail-remote-change-text')).toContain('live.changedBy');

      root()
        .querySelector<HTMLElement>('[data-testid="kn-story-detail-remote-change-reload"]')!
        .click();
      await fixture.whenStable();
      expect(nameInput().value).toBe('Their name');
      expect(has('kn-story-detail-remote-change')).toBe(false);
    });

    it('takes a change of other fields (counters, state) without a notice or losing the edits', async () => {
      await open(['PRODUCT_OWNER'], story());
      await type('My draft');
      await changed(story({ state: 'ACCEPTED', taskCount: 3 }), 'story.moved');
      expect(nameInput().value).toBe('My draft');
      expect(has('kn-story-detail-remote-change')).toBe(false);
      expect(root().querySelector('[aria-current="step"]')?.textContent).toContain(
        'backlog.state.ACCEPTED',
      );
    });

    it('clears the notice once the user saves over the newer version', async () => {
      await open(['PRODUCT_OWNER'], story());
      await type('My draft');
      await changed(story({ name: 'Their name' }));
      flushMembers();
      await fixture.whenStable();
      root().querySelector<HTMLElement>('[data-testid="kn-story-detail-save-button"]')!.click();
      await fixture.whenStable();
      const put = http.expectOne({ method: 'PUT', url: '/api/v1/projects/5/stories/10' });
      expect(put.request.body.name).toBe('My draft');
      put.flush(story({ name: 'My draft' }));
      await fixture.whenStable();
      expect(has('kn-story-detail-remote-change')).toBe(false);
    });

    it('closes with a notice naming the author when the story is deleted elsewhere', async () => {
      await open(['PRODUCT_OWNER'], story());
      const deleted = vi.fn();
      fixture.componentInstance.deleted.subscribe(deleted);
      events.emit(kanopEvent('story.deleted', { projectId: 5, id: 10, actorId: 2 }));
      flushMembers();
      await fixture.whenStable();
      expect(deleted).toHaveBeenCalledOnce();
      expect(notify).toHaveBeenCalledWith('live.deletedBy', { appearance: 'warning' });
    });

    it('ignores other stories and other projects', async () => {
      await open(['PRODUCT_OWNER'], story());
      await changed(story({ id: 11, name: 'Other story' }));
      events.emit(
        kanopEvent<Story>('story.updated', { projectId: 6, id: 10, item: story({ name: 'X' }) }),
      );
      await fixture.whenStable();
      expect(text('kn-story-detail-name')).toBe('Login page');
    });

    describe('drafts outside the form', () => {
      const drafts = () =>
        fixture.componentInstance as unknown as {
          effortDraft: { (): number | null; set(value: number | null): void };
          sprintDraft: () => number | null;
          planIn(sprintId: number): void;
        };

      it('keeps a picked effort, refreshes the clean form, and flags a newer effort', async () => {
        await open(['PRODUCT_OWNER'], story({ state: 'ACCEPTED' }));
        drafts().effortDraft.set(5);
        await fixture.whenStable();
        await changed(story({ state: 'ACCEPTED', name: 'Their name' }));
        expect(nameInput().value).toBe('Their name');
        expect(drafts().effortDraft()).toBe(5);
        expect(has('kn-story-detail-remote-change')).toBe(false);

        await changed(story({ state: 'ESTIMATED', name: 'Their name', effort: 8 }));
        flushMembers();
        await fixture.whenStable();
        expect(drafts().effortDraft()).toBe(5);
        expect(has('kn-story-detail-remote-change')).toBe(true);
        root()
          .querySelector<HTMLElement>('[data-testid="kn-story-detail-remote-change-reload"]')!
          .click();
        await fixture.whenStable();
        expect(drafts().effortDraft()).toBe(8);
      });

      it('keeps a picked sprint while its planning is on its way', async () => {
        await open(['PRODUCT_OWNER'], story({ state: 'ESTIMATED', effort: 3 }));
        drafts().planIn(8);
        await fixture.whenStable();
        expect(drafts().sprintDraft()).toBe(8);
        await changed(story({ state: 'ESTIMATED', effort: 3, name: 'Their name' }));
        expect(drafts().sprintDraft()).toBe(8);
        expect(nameInput().value).toBe('Their name');
        expect(has('kn-story-detail-remote-change')).toBe(false);

        http
          .expectOne('/api/v1/projects/5/stories/10/plan')
          .flush(story({ state: 'PLANNED', effort: 3, sprintId: 8, name: 'Their name' }));
        await fixture.whenStable();
        http.expectOne('/api/v1/projects/5/sprints/8').flush(sprint('WAIT'));
        await fixture.whenStable();
        expect(drafts().sprintDraft()).toBe(8);
        // The focus goes back to the sprint field, which reads its options.
        http
          .match((r) => r.url.endsWith('/sprints') || r.url.endsWith('/releases'))
          .forEach((request) => request.flush([]));
      });
    });

    it('reads the story again after a reset, and closes when it is gone', async () => {
      await open(['PRODUCT_OWNER'], story());
      const flushTests = () =>
        http.match('/api/v1/projects/5/stories/10/acceptance-tests').forEach((r) => r.flush([]));
      events.emit(kanopEvent('reset'));
      http.expectOne('/api/v1/projects/5/stories/10').flush(story({ name: 'Fresh' }));
      flushTests();
      await fixture.whenStable();
      expect(text('kn-story-detail-name')).toBe('Fresh');

      const deleted = vi.fn();
      fixture.componentInstance.deleted.subscribe(deleted);
      events.emit(kanopEvent('reset'));
      http
        .expectOne('/api/v1/projects/5/stories/10')
        .flush({ code: 'STORY_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
      flushTests();
      await fixture.whenStable();
      expect(deleted).toHaveBeenCalledOnce();
      expect(notify).toHaveBeenCalledWith('live.deleted', { appearance: 'warning' });
    });
  });
});
