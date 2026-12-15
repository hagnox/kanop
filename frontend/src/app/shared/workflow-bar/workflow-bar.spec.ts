// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { WorkflowBar } from './workflow-bar';

describe('WorkflowBar', () => {
  it('renders every step and marks the current one', async () => {
    await TestBed.configureTestingModule({
      imports: [
        WorkflowBar,
        TranslocoTestingModule.forRoot({
          langs: { en: { a: 'Todo', b: 'Done' }, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(WorkflowBar);
    fixture.componentRef.setInput('steps', [
      { state: 'TODO', labelKey: 'a' },
      { state: 'DONE', labelKey: 'b' },
    ]);
    fixture.componentRef.setInput('current', 'DONE');
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[data-testid="kn-workflow-step-TODO"]')?.textContent).toContain(
      'Todo',
    );
    expect(
      root.querySelector('[data-testid="kn-workflow-step-DONE"]')?.getAttribute('aria-current'),
    ).toBe('step');
    expect(
      root.querySelector('[data-testid="kn-workflow-step-TODO"]')?.hasAttribute('aria-current'),
    ).toBe(false);
  });
});
