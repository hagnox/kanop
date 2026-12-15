// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import {
  TUI_BREAKPOINT,
  type TuiBreakpointMediaKey,
  TuiDialogService,
  provideTaiga,
} from '@taiga-ui/core';
import { Observable, of } from 'rxjs';
import { provideFakeEvents } from '../../../../../core/events/testing';
import { ProjectContext } from '../../../../../core/project/project-context';
import { DocReference } from '../../../../../model/doc';
import { DocTreeStore } from '../../doc-tree-store';
import { docPage, docsProject, provideProjectDocs } from '../../testing';
import { DocPageEditor } from './doc-page-editor';
import { docReference } from '../../../../../core/docs/testing';

describe('DocPageEditor', () => {
  let fixture: ComponentFixture<DocPageEditor>;
  const breakpoint = signal<TuiBreakpointMediaKey>('desktopLarge');
  const picked: DocReference = docReference();
  const open = vi.fn((_component: unknown, _options: unknown): Observable<unknown> => of(picked));
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);
  const source = () => el<HTMLTextAreaElement>('kn-doc-editor-source')!;

  async function create(body: string, sectionMode = false) {
    await TestBed.configureTestingModule({
      imports: [
        DocPageEditor,
        TranslocoTestingModule.forRoot({
          langs: { en: { docs: { editor: { placeholders: { text: 'text' } } } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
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
        { provide: TUI_BREAKPOINT, useValue: breakpoint },
        { provide: TuiDialogService, useValue: { open } },
      ],
    }).compileComponents();
    TestBed.inject(ProjectContext).project.set(docsProject());
    fixture = TestBed.createComponent(DocPageEditor);
    fixture.componentRef.setInput('page', docPage({ id: 1 }));
    fixture.componentRef.setInput('title', 'Guide');
    fixture.componentRef.setInput('body', body);
    fixture.componentRef.setInput('sectionMode', sectionMode);
    await fixture.whenStable();
  }

  beforeEach(() => {
    breakpoint.set('desktopLarge');
    open.mockClear();
  });

  it('shows the source and the preview side by side on a wide screen', async () => {
    await create('# Title');
    expect(source().value).toBe('# Title');
    expect(el('kn-doc-editor-preview')?.querySelector('h1')?.textContent).toBe('Title');
    expect(el('kn-doc-editor-tab-write')).toBeNull();
  });

  it('names the side-by-side preview by its visible label, which is no heading of the page', async () => {
    await create('Text');
    const preview = el('kn-doc-editor-preview')!;
    const label = preview.querySelector('.preview-title')!;
    expect(label.tagName).toBe('SPAN');
    expect(preview.getAttribute('aria-labelledby')).toBe(label.id);
    expect(preview.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
  });

  it('brings the section of the cursor to the top of the side-by-side preview', async () => {
    await create(
      [
        'Intro',
        '',
        '## One',
        '',
        'Text',
        '',
        '```',
        '## not a heading',
        '```',
        '',
        '## Two',
        '',
        'More',
      ].join('\n'),
    );
    const preview = el('kn-doc-editor-preview')!;
    const scrollTo = vi.fn();
    preview.scrollTo = scrollTo as typeof preview.scrollTo;
    const two = preview.querySelectorAll('h2')[1];
    vi.spyOn(preview, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 400, 300));
    vi.spyOn(two, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 350, 400, 30));
    const moveTo = (text: string) => {
      const at = source().value.indexOf(text);
      source().setSelectionRange(at, at);
      source().dispatchEvent(new KeyboardEvent('keyup'));
    };

    moveTo('More');
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 242 });
    moveTo('## Two');
    expect(scrollTo).toHaveBeenCalledTimes(1);
    moveTo('Intro');
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 });
  });

  it('puts the source and the preview behind tabs below 1280 px', async () => {
    breakpoint.set('desktopSmall');
    await create('Text');
    expect(el('kn-doc-editor-preview')).toBeNull();
    el('kn-doc-editor-tab-preview')!.click();
    await fixture.whenStable();
    expect(el('kn-doc-editor-preview')?.textContent).toContain('Text');
    expect(source().closest('[hidden]')).toBeTruthy();
  });

  it('puts the editor behind tabs below 900 px of its own width, a section or the whole page', async () => {
    type Resize = (entries: { contentRect: { width: number } }[]) => void;
    const observed = new Map<Element, Resize>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly callback: Resize) {}
        observe(target: Element): void {
          observed.set(target, this.callback);
        }
        disconnect(): void {}
      },
    );
    const resize = (width: number) =>
      observed.get(fixture.nativeElement)!([{ contentRect: { width } }]);
    try {
      await create('Text', true);
      resize(688);
      await fixture.whenStable();
      expect(el('kn-doc-editor-tab-write')).toBeTruthy();
      expect(el('kn-doc-editor-preview')).toBeNull();
      resize(960);
      await fixture.whenStable();
      expect(el('kn-doc-editor-tab-write')).toBeNull();
      expect(el('kn-doc-editor-preview')).toBeTruthy();

      fixture.componentRef.setInput('sectionMode', false);
      resize(688);
      await fixture.whenStable();
      expect(el('kn-doc-editor-tab-write')).toBeTruthy();
      expect(el('kn-doc-editor-preview')).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('brings a tool reached with the keyboard into view in the scrolling row', async () => {
    await create('Text');
    const table = el('kn-doc-editor-tool-table')!;
    const scrollIntoView = vi.fn();
    table.scrollIntoView = scrollIntoView;
    table.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  });

  it('applies a toolbar action to the selection and reports the new text', async () => {
    await create('make it loud');
    const changes: string[] = [];
    fixture.componentInstance.body.subscribe((body) => changes.push(body));
    source().setSelectionRange(8, 12);
    el('kn-doc-editor-tool-bold')!.click();
    await fixture.whenStable();
    expect(source().value).toBe('make it **loud**');
    expect(changes.at(-1)).toBe('make it **loud**');
    expect([source().selectionStart, source().selectionEnd]).toEqual([10, 14]);
  });

  it('runs the shortcuts: Ctrl+B in the source, Ctrl+S saves', async () => {
    await create('word');
    const saved = vi.fn();
    fixture.componentInstance.save.subscribe(saved);
    source().setSelectionRange(0, 4);
    source().dispatchEvent(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true }));
    source().dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
    await fixture.whenStable();
    expect(source().value).toBe('**word**');
    expect(saved).toHaveBeenCalledOnce();
  });

  it('inserts the reference picked in the picker at the cursor and reports it', async () => {
    await create('See');
    const references: DocReference[] = [];
    fixture.componentInstance.picked.subscribe((reference) => references.push(reference));
    source().setSelectionRange(3, 3);
    el('kn-doc-editor-tool-reference')!.click();
    await fixture.whenStable();
    expect(open).toHaveBeenCalledOnce();
    expect(source().value).toBe('See KAN-12');
    expect(references).toEqual([picked]);
  });

  it('shows the errors it is given', async () => {
    await create('');
    fixture.componentRef.setInput('bodyError', 'Too long');
    await fixture.whenStable();
    expect(el('kn-doc-editor-source-error')?.textContent).toContain('Too long');
    expect(el('kn-doc-editor-preview-empty')).toBeTruthy();
  });
});
