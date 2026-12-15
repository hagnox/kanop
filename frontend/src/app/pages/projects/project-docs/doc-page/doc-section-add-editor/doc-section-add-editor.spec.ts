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
import { SectionAddDraft, sectionMarkdown } from '../doc-section-drafts';
import { DocSectionAddEditor } from './doc-section-add-editor';

@Component({
  imports: [DocSectionAddEditor],
  template: `<kn-doc-section-add-editor
    [draft]="draft()"
    label="After Setup"
    [page]="page"
    (save)="saved = saved + 1"
    (cancel)="cancelled = cancelled + 1"
  />`,
})
class Host {
  readonly draft = signal(new SectionAddDraft({ anchor: 'setup', intro: false }, null, 3, 3));
  readonly page = docPage({ id: 2, title: 'Guide' });
  saved = 0;
  cancelled = 0;
}

describe('DocSectionAddEditor', () => {
  let fixture: ComponentFixture<Host>;
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);
  const draft = () => fixture.componentInstance.draft();

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Host,
        TranslocoTestingModule.forRoot({
          langs: { en: { docs: { addSection: { headingRequired: 'Give it a heading' } } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideProjectDocs(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideRouter([]),
        provideFakeEvents(),
        DocTreeStore,
        { provide: TUI_BREAKPOINT, useValue: signal('desktopLarge') },
        {
          provide: MermaidRenderer,
          useValue: { render: () => Promise.resolve(MERMAID_INVALID) },
        },
      ],
    }).compileComponents();
    TestBed.inject(ProjectContext).project.set(docsProject());
    fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
  });

  async function fill(testId: string, value: string) {
    const field = el<HTMLInputElement | HTMLTextAreaElement>(testId)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function submit() {
    el<HTMLButtonElement>('kn-doc-section-add-save')!.click();
    await fixture.whenStable();
  }

  it('is named after the place it adds to and found by it', () => {
    expect(el('kn-doc-section-add-setup')).not.toBeNull();
    expect(el('kn-doc-section-add-title')!.textContent).toContain('After Setup');
    const host = el('kn-doc-section-add-setup')!;
    expect(host.getAttribute('role')).toBe('group');
    expect(document.getElementById(host.getAttribute('aria-labelledby')!)).toBe(
      el('kn-doc-section-add-title'),
    );
  });

  it('starts at the level of the section it follows and previews the section', async () => {
    expect(el('kn-doc-section-add-level-3')!.getAttribute('aria-pressed')).toBe('true');
    await fill('kn-doc-section-add-heading', 'Upgrade');
    await fill('kn-doc-editor-source', 'Run the *script*.');
    el<HTMLButtonElement>('kn-doc-section-add-level-2')!.click();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 200));
    await fixture.whenStable();

    expect(draft().input()).toEqual({ heading: 'Upgrade', level: 2, text: 'Run the *script*.' });
    expect(draft().dirty()).toBe(true);
    // The same editor as a section's: its toolbar works on the text.
    expect(el('kn-doc-editor-toolbar')).not.toBeNull();
    expect(document.activeElement).toBe(el('kn-doc-section-add-heading'));
    const preview = el('kn-doc-editor-preview')!;
    expect(preview.querySelector('h2')!.textContent).toBe('Upgrade');
    expect(preview.querySelector('em')!.textContent).toBe('script');
  });

  it('requires a heading', async () => {
    await fill('kn-doc-editor-source', 'Only text');
    await submit();
    expect(fixture.componentInstance.saved).toBe(0);
    expect(el('kn-doc-section-add-heading-error')!.textContent).toContain('Give it a heading');
    expect(document.activeElement).toBe(el('kn-doc-section-add-heading'));
  });

  it('asks the page to save it, or to cancel, also with Escape', async () => {
    await fill('kn-doc-section-add-heading', 'Upgrade');
    await submit();
    expect(fixture.componentInstance.saved).toBe(1);

    el('kn-doc-section-add-cancel')!.click();
    el('kn-doc-editor-source')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(fixture.componentInstance.cancelled).toBe(2);
  });

  it('shows what the draft holds when drawn again, and its failure', async () => {
    draft().heading.set('Kept');
    draft().failed.set(true);
    const again = TestBed.createComponent(Host);
    again.componentInstance.draft.set(draft());
    await again.whenStable();
    const root = again.nativeElement as HTMLElement;
    expect(
      root.querySelector<HTMLInputElement>('[data-testid="kn-doc-section-add-heading"]')!.value,
    ).toBe('Kept');
    expect(root.querySelector('[data-testid="kn-doc-section-add-failure"]')).not.toBeNull();
  });
});

describe('sectionMarkdown', () => {
  it('writes the heading at its level, then the text', () => {
    expect(sectionMarkdown({ heading: ' Upgrade ', level: 3, text: 'Run it.\n' })).toBe(
      '### Upgrade\n\nRun it.',
    );
    expect(sectionMarkdown({ heading: 'Upgrade', level: 2, text: '  ' })).toBe('## Upgrade');
  });
});
