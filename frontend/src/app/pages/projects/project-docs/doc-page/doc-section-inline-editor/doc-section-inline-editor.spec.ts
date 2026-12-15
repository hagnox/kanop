// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TUI_BREAKPOINT, provideTaiga } from '@taiga-ui/core';
import { MERMAID_INVALID, MermaidRenderer } from '../../../../../core/docs/mermaid-renderer';
import { provideFakeEvents } from '../../../../../core/events/testing';
import { ProjectContext } from '../../../../../core/project/project-context';
import { DocTreeStore } from '../../doc-tree-store';
import { docPage, docsProject, provideProjectDocs } from '../../testing';
import { SectionEditDraft } from '../doc-section-drafts';
import { DocSectionInlineEditor } from './doc-section-inline-editor';

const setup = () =>
  new SectionEditDraft(
    { anchor: 'setup', intro: false },
    {
      baseVersion: 3,
      anchor: 'setup',
      heading: 'Setup',
      intro: false,
      original: '## Setup\n\nRun it.\n\n',
      nextLine: '',
    },
  );

@Component({
  imports: [DocSectionInlineEditor],
  template: `<kn-doc-section-inline-editor
    [draft]="draft()"
    [page]="page"
    (save)="saved = saved + 1"
    (cancel)="cancelled = cancelled + 1"
  />`,
})
class Host {
  readonly draft = signal(setup());
  readonly page = docPage({ id: 2, title: 'Guide' });
  saved = 0;
  cancelled = 0;
}

describe('DocSectionInlineEditor', () => {
  let fixture: ComponentFixture<Host>;
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);
  const draft = () => fixture.componentInstance.draft();

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Host,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideProjectDocs(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTaiga(),
        provideFakeEvents(),
        DocTreeStore,
        { provide: TUI_BREAKPOINT, useValue: signal('desktopLarge') },
        { provide: MermaidRenderer, useValue: { render: () => Promise.resolve(MERMAID_INVALID) } },
      ],
    }).compileComponents();
    TestBed.inject(ProjectContext).project.set(docsProject());
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
  });

  it('edits the section text held by its draft, under a title naming it', async () => {
    const host = el('kn-doc-section-editor-setup')!;
    expect(host.getAttribute('role')).toBe('group');
    expect(document.getElementById(host.getAttribute('aria-labelledby')!)).toBe(
      el('kn-doc-section-title'),
    );
    expect(el('kn-doc-editor-title')).toBeNull();
    const source = el<HTMLTextAreaElement>('kn-doc-editor-source')!;
    expect(source.value).toBe('## Setup\n\nRun it.');
    expect(draft().dirty()).toBe(false);

    source.value = '## Setup\n\nRun it twice.';
    source.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(draft().body()).toBe('## Setup\n\nRun it twice.');
    expect(draft().dirty()).toBe(true);
  });

  it('asks the page to save or cancel, also with Escape', () => {
    el('kn-doc-section-save')!.click();
    expect(fixture.componentInstance.saved).toBe(1);
    el('kn-doc-section-cancel')!.click();
    el('kn-doc-editor-source')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(fixture.componentInstance.cancelled).toBe(2);
  });

  it('shows the section saving', async () => {
    draft().saving.set(true);
    await fixture.whenStable();
    expect(el<HTMLButtonElement>('kn-doc-section-cancel')!.disabled).toBe(true);
  });
});
