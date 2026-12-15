// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { release, sprint } from '../../../core/backlog/testing';
import { TimeboxAction, TimeboxActions, TimeboxDetail } from './timebox-detail';

const none: TimeboxActions = {
  edit: false,
  delete: false,
  activate: false,
  close: false,
  reopen: false,
};

describe('TimeboxDetail', () => {
  let fixture: ComponentFixture<TimeboxDetail>;
  const el = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        TimeboxDetail,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga(), provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(TimeboxDetail);
  });

  it('shows a sprint with its next transition and its notes tab', async () => {
    fixture.componentRef.setInput('item', {
      kind: 'sprint',
      sprint: sprint({ goal: 'Ship login', retrospective: 'Went well' }),
    });
    fixture.componentRef.setInput('actions', { ...none, activate: true, edit: true });
    await fixture.whenStable();
    const actions: TimeboxAction[] = [];
    fixture.componentInstance.action.subscribe((action) => actions.push(action));
    expect(el('kn-sprint-detail-goal')?.textContent).toContain('Ship login');
    el('kn-sprint-detail-action-activate')!.click();
    el('kn-sprint-detail-edit-button')!.click();
    expect(actions).toEqual(['activate', 'edit']);
    expect(el('kn-sprint-detail-delete-button')).toBeNull();
    el('kn-sprint-detail-tab-notes')!.click();
    await fixture.whenStable();
    expect(el('kn-sprint-detail-retrospective')?.textContent).toContain('Went well');
  });

  it('counts the attachments on their tab and lists them once a project is given', async () => {
    fixture.componentRef.setInput('item', {
      kind: 'release',
      release: release({ attachmentCount: 3 }),
    });
    fixture.componentRef.setInput('actions', none);
    await fixture.whenStable();
    expect(el('kn-release-detail-tab-attachments')?.textContent).toContain('3');
    el('kn-release-detail-tab-attachments')!.click();
    await fixture.whenStable();
    expect(el('kn-release-detail-tab-panel-attachments')).toBeTruthy();
    expect(el('kn-attachments')).toBeNull();
  });

  it('links a sprint to its retrospective board only when given the route', async () => {
    fixture.componentRef.setInput('item', { kind: 'sprint', sprint: sprint() });
    fixture.componentRef.setInput('actions', none);
    await fixture.whenStable();
    expect(el('kn-sprint-detail-retrospective-button')).toBeNull();
    fixture.componentRef.setInput('retrospectiveLink', ['/projects', 5, 'retrospective', 9]);
    await fixture.whenStable();
    expect(el('kn-sprint-detail-retrospective-button')?.getAttribute('href')).toBe(
      '/projects/5/retrospective/9',
    );
  });

  it('closes on Escape, but not while a menu of the panel is open', async () => {
    fixture.componentRef.setInput('item', { kind: 'release', release: release() });
    fixture.componentRef.setInput('actions', none);
    await fixture.whenStable();
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);
    const host = fixture.nativeElement as HTMLElement;
    const escape = (target: HTMLElement) =>
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    const trigger = document.createElement('button');
    trigger.setAttribute('aria-expanded', 'true');
    host.append(trigger);
    escape(trigger);
    expect(closed).toBe(0);

    escape(host);
    expect(closed).toBe(1);
    trigger.remove();
  });

  it('gives the focus back to the menu of its release once closed', async () => {
    const menu = document.createElement('button');
    menu.dataset['testid'] = 'kn-release-7-menu';
    document.body.append(menu);
    fixture.componentRef.setInput('item', { kind: 'release', release: release({ id: 7 }) });
    fixture.componentRef.setInput('actions', none);
    await fixture.whenStable();

    fixture.destroy();

    expect(document.activeElement).toBe(menu);
    menu.remove();
  });

  it('formats the dates like the planning window', async () => {
    fixture.componentRef.setInput('item', { kind: 'sprint', sprint: sprint() });
    fixture.componentRef.setInput('actions', none);
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Jan 1, 2026');
    expect(text).not.toContain('2026-01-01');
  });

  it('shows a release with its Details and Notes tabs and offers close while it runs', async () => {
    fixture.componentRef.setInput('item', {
      kind: 'release',
      release: release({ vision: 'Go live', state: 'IN_PROGRESS' }),
    });
    fixture.componentRef.setInput('actions', { ...none, close: true });
    await fixture.whenStable();
    expect(el('kn-release-detail-action-close')).toBeTruthy();
    expect(el('kn-release-detail-tab-details')).toBeTruthy();
    expect(el('kn-release-detail-vision')).toBeNull();
    el('kn-release-detail-tab-notes')!.click();
    await fixture.whenStable();
    expect(el('kn-release-detail-vision')?.textContent).toContain('Go live');
    expect(el('kn-release-detail-vision-input')).toBeNull();
  });

  it('edits the release vision in its Notes tab and emits it on save', async () => {
    fixture.componentRef.setInput('item', {
      kind: 'release',
      release: release({ vision: 'Go live' }),
    });
    fixture.componentRef.setInput('actions', { ...none, edit: true });
    fixture.componentRef.setInput('tab', 'notes');
    await fixture.whenStable();
    const saved: string[] = [];
    fixture.componentInstance.saveVision.subscribe((vision) => saved.push(vision));
    const save = el('kn-release-detail-vision-save') as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    const input = el('kn-release-detail-vision-input') as HTMLTextAreaElement;
    expect(input.value).toBe('Go live');
    input.value = 'Go live in June\nwith the pilot';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(save.disabled).toBe(false);
    save.click();
    expect(saved).toEqual(['Go live in June\nwith the pilot']);
  });

  it('keeps the vision being typed when the release changes elsewhere, follows it otherwise', async () => {
    const shown = (vision: string, sprintCount = 0) => ({
      kind: 'release' as const,
      release: release({ vision, sprintCount }),
    });
    fixture.componentRef.setInput('item', shown('Go live'));
    fixture.componentRef.setInput('actions', { ...none, edit: true });
    fixture.componentRef.setInput('tab', 'notes');
    await fixture.whenStable();
    const input = el('kn-release-detail-vision-input') as HTMLTextAreaElement;
    fixture.componentRef.setInput('item', shown('Go live in May'));
    await fixture.whenStable();
    expect(input.value).toBe('Go live in May');
    input.value = 'Typed here';
    input.dispatchEvent(new Event('input'));
    fixture.componentRef.setInput('item', shown('Go live in May', 3));
    await fixture.whenStable();
    expect(input.value).toBe('Typed here');
    fixture.componentRef.setInput('item', shown('Changed by someone else', 3));
    await fixture.whenStable();
    expect(input.value).toBe('Typed here');
  });
});
