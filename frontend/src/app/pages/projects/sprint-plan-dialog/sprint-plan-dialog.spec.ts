// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { Story } from '../../../model/backlog';
import { sprint, story } from '../../../core/backlog/testing';
import { SprintPlanData, SprintPlanDialog } from './sprint-plan-dialog';

describe('SprintPlanDialog', () => {
  let fixture: ComponentFixture<SprintPlanDialog>;
  const completeWith = vi.fn();
  const el = <T extends HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);

  async function open(
    stories: Story[] = [story({ id: 1, uid: 1, effort: 3 }), story({ id: 2, uid: 2, effort: 5 })],
  ) {
    await TestBed.configureTestingModule({
      imports: [
        SprintPlanDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            completeWith,
            $implicit: { complete: vi.fn() },
            data: { sprint: sprint(), stories, pkey: 'KAN' } satisfies SprintPlanData,
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(SprintPlanDialog);
    await fixture.whenStable();
  }

  // A real click: it does nothing on a disabled box, unlike a dispatched change event.
  const toggle = (testId: string) => el<HTMLInputElement>(testId)!.click();

  beforeEach(() => completeWith.mockClear());

  it('returns the checked stories in backlog order', async () => {
    await open();
    const submit = el<HTMLButtonElement>('kn-sprint-plan-submit-button')!;
    expect(submit.disabled).toBe(true);
    toggle('kn-sprint-plan-story-2');
    toggle('kn-sprint-plan-story-1');
    await fixture.whenStable();
    expect(submit.disabled).toBe(false);
    submit.click();
    expect(completeWith.mock.calls[0][0].map((s: { id: number }) => s.id)).toEqual([1, 2]);
  });

  it('totals the points of the checked stories', async () => {
    await open();
    toggle('kn-sprint-plan-story-2');
    await fixture.whenStable();
    expect(fixture.componentInstance['points']()).toBe(5);
    toggle('kn-sprint-plan-story-1');
    await fixture.whenStable();
    expect(fixture.componentInstance['points']()).toBe(8);
  });

  it('checks and unchecks every story at once', async () => {
    await open();
    toggle('kn-sprint-plan-all');
    await fixture.whenStable();
    expect(el<HTMLInputElement>('kn-sprint-plan-story-1')!.checked).toBe(true);
    expect(el<HTMLInputElement>('kn-sprint-plan-story-2')!.checked).toBe(true);
    toggle('kn-sprint-plan-all');
    await fixture.whenStable();
    expect(el<HTMLInputElement>('kn-sprint-plan-story-1')!.checked).toBe(false);
  });

  it('renders enabled, editable boxes (tuiCheckbox bound to a control)', async () => {
    await open();
    for (const testId of [
      'kn-sprint-plan-all',
      'kn-sprint-plan-story-1',
      'kn-sprint-plan-story-2',
    ]) {
      const box = el<HTMLInputElement>(testId)!;
      expect(box.disabled).toBe(false);
      expect(box.classList).not.toContain('_readonly');
    }
    toggle('kn-sprint-plan-story-1');
    await fixture.whenStable();
    expect(el<HTMLInputElement>('kn-sprint-plan-story-1')!.checked).toBe(true);
    expect(el<HTMLInputElement>('kn-sprint-plan-all')!.checked).toBe(false);
    toggle('kn-sprint-plan-story-2');
    await fixture.whenStable();
    expect(el<HTMLInputElement>('kn-sprint-plan-all')!.checked).toBe(true);
  });

  it('says when no estimated story is waiting', async () => {
    await open([]);
    expect(el('kn-sprint-plan-empty')).toBeTruthy();
    expect(el<HTMLButtonElement>('kn-sprint-plan-submit-button')!.disabled).toBe(true);
  });
});
