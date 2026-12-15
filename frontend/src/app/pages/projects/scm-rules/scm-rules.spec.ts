// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { scmRules } from '../../../core/scm/testing';
import { ScmRules as Rules } from '../../../model/scm';
import { ScmRules } from './scm-rules';

describe('ScmRules', () => {
  let fixture: ComponentFixture<ScmRules>;
  let http: HttpTestingController;
  let toasts: { text: string; appearance: string }[];
  const url = '/api/v1/projects/5/scm/rules';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);
  const toggle = (rule: string) => query<HTMLInputElement>(`kn-scm-rule-${rule}`)!;

  async function render(editable: boolean, rules: Rules = scmRules(), kanban = true) {
    await TestBed.configureTestingModule({
      imports: [
        ScmRules,
        TranslocoTestingModule.forRoot({
          langs: { en: { errors: { FORBIDDEN: 'Not allowed.' } }, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        {
          provide: TuiNotificationService,
          useValue: {
            open: (text: string, options: { appearance: string }) => {
              toasts.push({ text, appearance: options.appearance });
              return of(undefined);
            },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    toasts = [];
    fixture = TestBed.createComponent(ScmRules);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('editable', editable);
    fixture.componentRef.setInput('kanban', kanban);
    await fixture.whenStable();
    http.expectOne(url).flush(rules);
    await fixture.whenStable();
  }

  const submit = async () => {
    query<HTMLFormElement>('kn-scm-rules-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };

  afterEach(() => http.verify());

  it('shows the four rules in the order of a story, as stored', async () => {
    await render(true, scmRules({ closeTasksOnMerge: true }));
    const order = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid^="kn-scm-rule-"]'),
    ).map((element) => element.getAttribute('data-testid'));
    expect(order).toEqual([
      'kn-scm-rule-startStoryOnBranch',
      'kn-scm-rule-closeTaskOnClosingCommit',
      'kn-scm-rule-closeTasksOnMerge',
      'kn-scm-rule-closeStoryOnMerge',
    ]);
    expect(toggle('closeTasksOnMerge').checked).toBe(true);
    expect(toggle('startStoryOnBranch').checked).toBe(false);
    expect(toggle('startStoryOnBranch').getAttribute('aria-describedby')).toBe(
      'kn-scm-rule-startStoryOnBranch-hint',
    );
  });

  it('hides the Kanban-only branch rule in a Scrum project and never sends it', async () => {
    await render(true, scmRules({ startStoryOnBranch: true }), false);
    expect(query('kn-scm-rule-startStoryOnBranch')).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('#kn-scm-rule-startStoryOnBranch-hint'),
    ).toBeNull();
    toggle('closeTasksOnMerge').click();
    await fixture.whenStable();
    await submit();
    const request = http.expectOne(url);
    expect(request.request.body).toEqual({ closeTasksOnMerge: true });
    request.flush(scmRules({ startStoryOnBranch: true, closeTasksOnMerge: true }));
    await fixture.whenStable();
    expect(query('kn-scm-rule-startStoryOnBranch')).toBeNull();
  });

  it('saves only the switched rules', async () => {
    await render(true);
    expect(query<HTMLButtonElement>('kn-scm-rules-save-button')!.disabled).toBe(true);
    toggle('closeStoryOnMerge').click();
    await fixture.whenStable();
    expect(query<HTMLButtonElement>('kn-scm-rules-save-button')!.disabled).toBe(false);
    await submit();
    const request = http.expectOne(url);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ closeStoryOnMerge: true });
    request.flush(scmRules({ closeStoryOnMerge: true, closeTasksOnMerge: true }));
    await fixture.whenStable();
    expect(toggle('closeTasksOnMerge').checked).toBe(true);
    expect(toasts).toEqual([{ text: 'scm.rules.saved', appearance: 'positive' }]);
    expect(query<HTMLButtonElement>('kn-scm-rules-save-button')!.disabled).toBe(true);
  });

  it('shows a refused save as an error toast', async () => {
    await render(true);
    toggle('closeTasksOnMerge').click();
    await fixture.whenStable();
    await submit();
    http.expectOne(url).flush({ code: 'FORBIDDEN' }, { status: 403, statusText: 'x' });
    await fixture.whenStable();
    expect(toasts).toEqual([{ text: 'Not allowed.', appearance: 'negative' }]);
  });

  it('is read only without the edit right', async () => {
    await render(false, scmRules({ startStoryOnBranch: true }));
    expect(toggle('startStoryOnBranch').disabled).toBe(true);
    expect(toggle('startStoryOnBranch').checked).toBe(true);
    expect(query('kn-scm-rules-save-button')).toBeNull();
  });

  it('offers a retry when the rules cannot be loaded', async () => {
    await TestBed.configureTestingModule({
      imports: [
        ScmRules,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ScmRules);
    fixture.componentRef.setInput('projectId', 5);
    await fixture.whenStable();
    http.expectOne(url).flush(null, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    expect(query('kn-scm-rules-error')).toBeTruthy();
    query('kn-scm-rules-retry')!.click();
    http.expectOne(url).flush(scmRules());
    await fixture.whenStable();
    expect(query('kn-scm-rules-form')).toBeTruthy();
  });
});
