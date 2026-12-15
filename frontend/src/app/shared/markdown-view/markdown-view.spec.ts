// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TUI_DARK_MODE, provideTaiga } from '@taiga-ui/core';
import { vi } from 'vitest';
import {
  MERMAID_INVALID,
  MERMAID_TIMEOUT,
  MermaidRenderer,
} from '../../core/docs/mermaid-renderer';
import { DocReference } from '../../model/doc';
import { MarkdownOpenPart } from './inline-parts';
import { MarkdownSectionSpot, MarkdownView } from './markdown-view';
import { docReference } from '../../core/docs/testing';

const PAGE: DocReference = docReference({
  reference: 'KAN-D4',
  type: 'DOC_PAGE',
  id: 40,
  projectId: 3,
  name: 'Architecture',
  state: null,
});

describe('MarkdownView', () => {
  async function render(
    source: string,
    references: DocReference[] = [],
    mermaid = { render: vi.fn().mockResolvedValue(MERMAID_INVALID) },
  ) {
    await TestBed.configureTestingModule({
      imports: [
        MarkdownView,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              docs: {
                markdown: {
                  diagram: 'Diagram',
                  kinds: { flowchart: 'Flowchart' },
                  imageMissing: 'Image not available',
                  imageMissingNamed: 'Image not available: {{label}}',
                  codeScroll: 'Wide code',
                  tableScroll: 'Wide table',
                },
                mermaid: { error: 'Not drawn', timeout: 'Too slow', scroll: 'Wide diagram' },
              },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideRouter([]),
        { provide: MermaidRenderer, useValue: mermaid },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(MarkdownView);
    fixture.componentRef.setInput('source', source);
    fixture.componentRef.setInput('references', references);
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    return { host: fixture.nativeElement as HTMLElement, mermaid, fixture };
  }

  it('shows raw HTML as text', async () => {
    const { host } = await render('<b onclick="x()">bold</b>');
    expect(host.querySelector('b')).toBeNull();
    expect(host.textContent).toContain('<b onclick="x()">bold</b>');
  });

  it('gives the headings prefixed, unique ids', async () => {
    const { host } = await render('# Intro\n\n## Intro');
    expect([...host.querySelectorAll('h1, h2')].map((heading) => heading.id)).toEqual([
      'kn-md-intro',
      'kn-md-intro-1',
    ]);
  });

  it('tells its headings, ids and levels after each render', async () => {
    const { fixture } = await render('# Intro\n\n## Set *up*');
    const headings = vi.fn();
    fixture.componentInstance.headings.subscribe(headings);
    fixture.componentRef.setInput('source', '## Set *up*\n\n### Tips');
    await fixture.whenStable();
    expect(headings).toHaveBeenLastCalledWith([
      { id: 'kn-md-set-up', text: 'Set up', level: 2 },
      { id: 'kn-md-tips', text: 'Tips', level: 3 },
    ]);
  });

  it('puts an edit button above each mermaid diagram and next to each draw.io diagram', async () => {
    const mermaid = {
      render: vi.fn((source: string) =>
        Promise.resolve(source.startsWith('graph') ? 'blob:drawn' : MERMAID_INVALID),
      ),
    };
    const source =
      'Intro.\n\n```mermaid\ngraph TD\n```\n\n```mermaid\nnot a diagram\n```\n\n![Plan](attachment:7)';
    const { host, fixture } = await render(source, [], mermaid);
    fixture.componentRef.setInput('attachmentUrl', (id: number) => `/files/${id}`);
    fixture.componentRef.setInput('drawings', new Set([7]));
    fixture.componentRef.setInput('diagramEdit', true);
    fixture.componentRef.setInput('drawingEdit', true);
    await fixture.whenStable();

    const ids = [...host.querySelectorAll<HTMLButtonElement>('kn-markdown-edit-button button')].map(
      (button) => button.dataset['testid'],
    );
    expect(ids).toEqual([
      'kn-markdown-diagram-edit-0',
      'kn-markdown-diagram-edit-1',
      'kn-markdown-drawing-edit-7',
    ]);
    // In a bar above the diagram, never over it.
    const frame = host.querySelector('.kn-md-diagram-frame')!;
    expect(frame.firstElementChild!.classList).toContain('kn-md-diagram-edit');
    expect(frame.lastElementChild!.classList).toContain('kn-md-fence');
    const diagrams = vi.fn();
    const drawings = vi.fn();
    fixture.componentInstance.editDiagram.subscribe(diagrams);
    fixture.componentInstance.editDrawing.subscribe(drawings);
    host.querySelector<HTMLButtonElement>('[data-testid="kn-markdown-diagram-edit-1"]')!.click();
    expect(diagrams).toHaveBeenCalledWith({
      content: 'not a diagram\n',
      start: 6,
      end: 9,
      index: 1,
    });
    host.querySelector<HTMLButtonElement>('[data-testid="kn-markdown-drawing-edit-7"]')!.click();
    expect(drawings).toHaveBeenCalledWith(7);

    fixture.componentRef.setInput('diagramEdit', false);
    fixture.componentRef.setInput('drawingEdit', false);
    await fixture.whenStable();
    expect(host.querySelector('kn-markdown-edit-button')).toBeNull();
  });

  it('gives the focus to an edit button once the page shows it again, unless the reader moved on', async () => {
    const { host, fixture } = await render('```mermaid\ngraph TD\n```');
    fixture.componentRef.setInput('diagramEdit', true);
    await fixture.whenStable();
    document.body.append(fixture.nativeElement);
    const settle = async () => {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      await fixture.whenStable();
    };
    const pen = () =>
      host.querySelector<HTMLButtonElement>('[data-testid="kn-markdown-diagram-edit-0"]')!;

    fixture.componentInstance.focusEditButton('kn-markdown-diagram-edit-0');
    fixture.componentRef.setInput('source', '```mermaid\ngraph LR\n```');
    await settle();
    expect(document.activeElement).toBe(pen());

    const comment = document.createElement('textarea');
    document.body.append(comment);
    comment.focus();
    fixture.componentInstance.focusEditButton('kn-markdown-diagram-edit-0');
    fixture.componentRef.setInput('source', '```mermaid\ngraph TD\n```');
    await settle();
    expect(document.activeElement).toBe(comment);
    comment.remove();
    fixture.nativeElement.remove();
  });

  it('puts an edit button on each section heading when sections can be edited', async () => {
    const { host, fixture } = await render(
      '## Set *up*\n\ntext\n\nPlain\n-----\n\n> ## Quoted\n\n### Tips',
    );
    expect(host.querySelector('.kn-md-section-edit')).toBeNull();

    fixture.componentRef.setInput('sectionEdit', true);
    await fixture.whenStable();
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('.kn-md-section-edit button')];
    expect(buttons.map((button) => button.dataset['testid'])).toEqual([
      'kn-markdown-section-edit-set-up',
      'kn-markdown-section-edit-tips',
    ]);
    expect(host.querySelector('h2')!.getAttribute('aria-label')).toBe('Set up');
    const edit = vi.fn();
    fixture.componentInstance.editSection.subscribe(edit);
    buttons[1].click();
    expect(edit).toHaveBeenCalledWith('tips');

    fixture.componentRef.setInput('sectionEdit', false);
    await fixture.whenStable();
    expect(host.querySelector('.kn-md-section-edit')).toBeNull();
  });

  it('fades the edit buttons in as write mode begins, not when a later render mounts them again', async () => {
    const { host, fixture } = await render('## Setup\n\ntext');
    expect(host.classList).not.toContain('kn-md_entering');

    fixture.componentRef.setInput('sectionEdit', true);
    await fixture.whenStable();
    expect(host.classList).toContain('kn-md_entering');
    await new Promise((resolve) => setTimeout(resolve, 350));
    await fixture.whenStable();
    expect(host.classList).not.toContain('kn-md_entering');

    fixture.componentRef.setInput('source', '## Setup\n\ntext, saved');
    fixture.componentRef.setInput('diagramEdit', true);
    await fixture.whenStable();
    expect(host.querySelector('.kn-md-section-edit')).toBeTruthy();
    expect(host.classList).not.toContain('kn-md_entering');
  });

  it('puts an edit button first in the intro when sections can be edited', async () => {
    const { host, fixture } = await render('Before the *first* heading.\n\n## Setup\n\ntext');
    expect(host.querySelector('.kn-md-intro-edit')).toBeNull();

    fixture.componentRef.setInput('sectionEdit', true);
    await fixture.whenStable();
    const intro = host.querySelector('.kn-md-intro-block')!;
    expect(intro.firstElementChild!.classList).toContain('kn-md-intro-edit');
    expect(intro.textContent).toContain('Before the first heading.');
    const edit = vi.fn();
    fixture.componentInstance.editIntro.subscribe(edit);
    intro.querySelector<HTMLButtonElement>('[data-testid="kn-markdown-intro-edit"]')!.click();
    expect(edit).toHaveBeenCalledTimes(1);
  });

  it('puts an add button between two sections and one at the end of the page', async () => {
    const { host, fixture } = await render(
      'Intro.\n\n## Setup\n\ntext\n\n### Linux\n\nmore\n\n## Usage\n\nend',
    );
    expect(host.querySelector('.kn-md-section-add')).toBeNull();
    expect(host.querySelector('[data-testid="kn-markdown-section-add-end"]')).toBeNull();

    fixture.componentRef.setInput('sectionAdd', true);
    await fixture.whenStable();
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('.kn-md-section-add button')];
    // Linux ends Setup: Setup's button is the one at that place. Usage ends the page.
    expect(buttons.map((button) => button.dataset['testid'])).toEqual([
      'kn-markdown-intro-add',
      'kn-markdown-section-add-setup',
    ]);
    // In the gap above the next heading, first in the next section.
    const usage = host.querySelector('#kn-md-usage')!.closest('.kn-md-section-block')!;
    expect(usage.firstElementChild!.classList).toContain('kn-md-section-add');
    const added: MarkdownSectionSpot[] = [];
    fixture.componentInstance.addSection.subscribe((spot) => added.push(spot));
    buttons[0].click();
    buttons[1].click();
    host.querySelector<HTMLButtonElement>('[data-testid="kn-markdown-section-add-end"]')!.click();
    expect(added).toEqual([
      { after: { anchor: '', intro: true }, level: 2 },
      { after: { anchor: 'setup', intro: false }, level: 2 },
      { after: null, level: 2 },
    ]);

    fixture.componentRef.setInput('sectionAdd', false);
    await fixture.whenStable();
    expect(host.querySelector('.kn-md-section-add')).toBeNull();
  });

  it('offers the level of the last heading at the end of the page', async () => {
    const { host, fixture } = await render('## Setup\n\n### Linux\n\nmore');
    fixture.componentRef.setInput('sectionAdd', true);
    await fixture.whenStable();
    const added = vi.fn();
    fixture.componentInstance.addSection.subscribe(added);
    host.querySelector<HTMLButtonElement>('[data-testid="kn-markdown-section-add-end"]')!.click();
    expect(added).toHaveBeenCalledWith({ after: null, level: 3 });
  });

  it('links a page reference to the docs page and navigates inside the app', async () => {
    const { host } = await render('See KAN-D4.', [PAGE]);
    const link = host.querySelector<HTMLAnchorElement>('a.kn-md-ref')!;
    expect(link.getAttribute('href')).toBe('/projects/KAN/docs/40');
    expect(link.title).toBe('Architecture');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Router).serializeUrl(navigate.mock.calls[0][0] as never)).toBe(
      '/projects/KAN/docs/40',
    );
  });

  it('lets a modified click on a reference reach the browser', async () => {
    const { host } = await render('See KAN-D4.', [PAGE]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    host.querySelector('a.kn-md-ref')!.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('follows application links with the router', async () => {
    const { host } = await render('[backlog](/projects/3/backlog?story=5)');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    host
      .querySelector('a')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(navigate).toHaveBeenCalledWith('/projects/3/backlog?story=5');
  });

  it('scrolls to the heading of an anchor link', async () => {
    const { host } = await render('[go](#target)\n\n## Target');
    const heading = host.querySelector('h2')!;
    heading.scrollIntoView = vi.fn();
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    host.querySelector('a')!.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(heading.scrollIntoView).toHaveBeenCalled();
  });

  it('shows the diagram the renderer draws, in the current theme', async () => {
    const { host, mermaid } = await render('```mermaid\ngraph TD\nA-->B\n```', [], {
      render: vi.fn().mockResolvedValue('blob:http://localhost/d'),
    });
    expect(mermaid.render).toHaveBeenCalledWith('graph TD\nA-->B\n', 'light');
    expect(host.querySelector('figure img')?.getAttribute('src')).toBe('blob:http://localhost/d');
    expect(host.querySelector('pre')).toBeNull();
  });

  it('redraws on a theme switch and ignores the late light diagram', async () => {
    let resolveLight: (url: string) => void = () => undefined;
    const mermaid = {
      render: vi
        .fn()
        .mockReturnValueOnce(new Promise<string>((resolve) => (resolveLight = resolve)))
        .mockResolvedValue('blob:http://localhost/dark'),
    };
    const { host, fixture } = await render('```mermaid\na\n```', [], mermaid);
    TestBed.inject(TUI_DARK_MODE).set(true);
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    resolveLight('blob:http://localhost/light');
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    expect(mermaid.render).toHaveBeenLastCalledWith('a\n', 'dark');
    expect(host.querySelector('img')?.getAttribute('src')).toBe('blob:http://localhost/dark');
  });

  it('shows a notice and the source of a diagram the renderer does not draw', async () => {
    const { host } = await render('```mermaid\ngraph TD\n```');
    expect(host.querySelector('pre > code')?.textContent).toBe('graph TD\n');
    expect(host.querySelector('img')).toBeNull();
    const notice = host.querySelector('[data-testid="kn-diagram-error"]');
    expect(notice?.hasAttribute('tuiNotification')).toBe(true);
    expect(notice?.textContent?.trim()).toBe('Not drawn');
  });

  it('shows the source of a diagram that took too long, and the others as soon as each is drawn', async () => {
    const { host } = await render('```mermaid\nslow\n```\n\n```mermaid\nquick\n```', [], {
      render: vi.fn((source: string) =>
        source === 'slow\n'
          ? Promise.resolve(MERMAID_TIMEOUT)
          : Promise.resolve('blob:http://localhost/quick'),
      ),
    });
    expect(host.querySelector('pre > code')?.textContent).toBe('slow\n');
    expect(host.querySelector('[data-testid="kn-diagram-error"]')?.textContent?.trim()).toBe(
      'Too slow',
    );
    expect(host.querySelector('img')?.getAttribute('src')).toBe('blob:http://localhost/quick');
  });

  it('draws each diagram without waiting for the slower ones', async () => {
    const { host } = await render('```mermaid\nslow\n```\n\n```mermaid\nquick\n```', [], {
      render: vi.fn((source: string) =>
        source === 'slow\n'
          ? new Promise(() => undefined)
          : Promise.resolve('blob:http://localhost/quick'),
      ),
    });
    expect(host.querySelector('img')?.getAttribute('src')).toBe('blob:http://localhost/quick');
    expect(host.querySelector('pre > code')?.textContent).toBe('slow\n');
  });

  it('shows no notice while the diagram is being drawn', async () => {
    const { host } = await render('```mermaid\na\n```', [], {
      render: vi.fn().mockReturnValue(new Promise(() => undefined)),
    });
    expect(host.querySelector('pre > code')?.textContent).toBe('a\n');
    expect(host.querySelector('[data-testid="kn-diagram-error"]')).toBeNull();
  });

  it('makes a diagram wider than the text a focusable, named region', async () => {
    let notify: (entries: { target: Element }[]) => void = () => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: typeof notify) {
          notify = callback;
        }
        observe(): void {}
        disconnect(): void {}
      },
    );
    try {
      const { host } = await render('```mermaid\na\n```', [], {
        render: vi.fn().mockResolvedValue('blob:http://localhost/d'),
      });
      const figure = host.querySelector('figure')!;
      Object.defineProperty(figure, 'scrollWidth', { configurable: true, value: 900 });
      Object.defineProperty(figure, 'clientWidth', { configurable: true, value: 500 });
      notify([{ target: figure }]);
      expect(figure.getAttribute('tabindex')).toBe('0');
      expect(figure.getAttribute('role')).toBe('region');
      expect(figure.getAttribute('aria-label')).toBe('Wide diagram');
      Object.defineProperty(figure, 'scrollWidth', { configurable: true, value: 500 });
      notify([{ target: figure }]);
      expect(figure.hasAttribute('tabindex')).toBe(false);
      expect(figure.hasAttribute('role')).toBe(false);
      figure.scrollTo = vi.fn();
      figure.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      expect(figure.scrollTo).not.toHaveBeenCalled();
      Object.defineProperty(figure, 'scrollWidth', { configurable: true, value: 900 });
      notify([{ target: figure }]);
      const end = new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true });
      figure.dispatchEvent(end);
      expect(figure.scrollTo).toHaveBeenCalledWith({ left: 900, behavior: 'smooth' });
      expect(end.defaultPrevented).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('marks the edges where a wide diagram is hidden, as it scrolls', async () => {
    let notify: (entries: { target: Element }[]) => void = () => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: typeof notify) {
          notify = callback;
        }
        observe(): void {}
        disconnect(): void {}
      },
    );
    try {
      const { host } = await render('```mermaid\na\n```', [], {
        render: vi.fn().mockResolvedValue('blob:http://localhost/d'),
      });
      const figure = host.querySelector('figure')!;
      Object.defineProperty(figure, 'scrollWidth', { configurable: true, value: 900 });
      Object.defineProperty(figure, 'clientWidth', { configurable: true, value: 500 });
      notify([{ target: figure }]);
      expect(figure.classList).toContain('kn-md-wide_hidden-end');
      expect(figure.classList).not.toContain('kn-md-wide_hidden-start');

      Object.defineProperty(figure, 'scrollLeft', { configurable: true, value: 200 });
      figure.dispatchEvent(new Event('scroll'));
      expect(figure.classList).toContain('kn-md-wide_hidden-start');
      expect(figure.classList).toContain('kn-md-wide_hidden-end');

      Object.defineProperty(figure, 'scrollLeft', { configurable: true, value: 400 });
      figure.dispatchEvent(new Event('scroll'));
      expect(figure.classList).toContain('kn-md-wide_hidden-start');
      expect(figure.classList).not.toContain('kn-md-wide_hidden-end');

      Object.defineProperty(figure, 'scrollWidth', { configurable: true, value: 500 });
      Object.defineProperty(figure, 'scrollLeft', { configurable: true, value: 0 });
      notify([{ target: figure }]);
      expect(figure.classList).not.toContain('kn-md-wide_hidden-start');
      expect(figure.classList).not.toContain('kn-md-wide_hidden-end');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('marks the edges where a wide table is hidden, as it scrolls', async () => {
    let notify: (entries: { target: Element }[]) => void = () => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: typeof notify) {
          notify = callback;
        }
        observe(): void {}
        disconnect(): void {}
      },
    );
    try {
      const { host } = await render('| a | b |\n|---|---|\n| 1 | 2 |');
      const table = host.querySelector('.kn-md-table')!;
      Object.defineProperty(table, 'scrollWidth', { configurable: true, value: 900 });
      Object.defineProperty(table, 'clientWidth', { configurable: true, value: 500 });
      notify([{ target: table }]);
      expect(table.getAttribute('aria-label')).toBe('Wide table');
      expect(table.classList).toContain('kn-md-wide_hidden-end');
      expect(table.classList).not.toContain('kn-md-wide_hidden-start');

      Object.defineProperty(table, 'scrollLeft', { configurable: true, value: 400 });
      table.dispatchEvent(new Event('scroll'));
      expect(table.classList).toContain('kn-md-wide_hidden-start');
      expect(table.classList).not.toContain('kn-md-wide_hidden-end');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('names a diagram by its own title, else by its kind', async () => {
    const titled = 'flowchart TD\naccTitle: Payment states\nA-->B\n';
    const { host } = await render(
      `\`\`\`mermaid\n${titled}\`\`\`\n\n\`\`\`mermaid\ngraph LR\nA-->B\n\`\`\`\n\n\`\`\`mermaid\npie\n\`\`\``,
      [],
      { render: vi.fn().mockResolvedValue('blob:http://localhost/d') },
    );
    expect([...host.querySelectorAll('img')].map((image) => image.alt)).toEqual([
      'Payment states',
      'Flowchart',
      'Diagram',
    ]);
  });

  it('makes a code block wider than the text a focusable, named region', async () => {
    let notify: (entries: { target: Element }[]) => void = () => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: typeof notify) {
          notify = callback;
        }
        observe(): void {}
        disconnect(): void {}
      },
    );
    try {
      const { host } = await render('```ts\nconst wide = 1;\n```');
      const pre = host.querySelector('pre')!;
      Object.defineProperty(pre, 'scrollWidth', { configurable: true, value: 900 });
      Object.defineProperty(pre, 'clientWidth', { configurable: true, value: 500 });
      notify([{ target: pre }]);
      expect(pre.getAttribute('tabindex')).toBe('0');
      expect(pre.getAttribute('role')).toBe('region');
      expect(pre.getAttribute('aria-label')).toBe('Wide code');
      pre.scrollTo = vi.fn();
      const home = new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true });
      pre.dispatchEvent(home);
      expect(pre.scrollTo).toHaveBeenCalledWith({ left: 0, behavior: 'smooth' });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('does not call the renderer without mermaid fences', async () => {
    const { mermaid } = await render('```ts\nx\n```');
    expect(mermaid.render).not.toHaveBeenCalled();
  });
});

@Component({
  imports: [MarkdownView],
  template: `<kn-markdown-view
      [source]="source()"
      [sectionEdit]="true"
      [sectionAdd]="true"
      [openParts]="parts()"
      [partTemplate]="part"
    />
    <ng-template #part let-key>
      <div class="editor" [attr.data-part]="key">
        <textarea [attr.aria-label]="key"></textarea>
        <kn-markdown-view source="### Linux" [headingAnchors]="false" />
      </div>
    </ng-template>`,
})
class PartsHost {
  readonly source = signal('Intro.\n\n## Setup\n\ntext\n\n### Linux\n\nmore\n\n## Usage\n\nend');
  readonly parts = signal<readonly MarkdownOpenPart[]>([]);
}

describe('MarkdownView open parts', () => {
  async function render() {
    await TestBed.configureTestingModule({
      imports: [
        PartsHost,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideRouter([]),
        { provide: MermaidRenderer, useValue: { render: vi.fn() } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(PartsHost);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const set = async (parts: MarkdownOpenPart[]) => {
      fixture.componentInstance.parts.set(parts);
      await fixture.whenStable();
    };
    const part = (key: string) => host.querySelector<HTMLElement>(`[data-part="${key}"]`);
    const button = (testId: string) => host.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    return { fixture, host, set, part, button };
  }

  const linux: MarkdownOpenPart = { key: 'edit:linux', place: 'in', anchor: 'linux', intro: false };

  it("shows an open section's editor in place of its content, the others as they read", async () => {
    const { host, set, part, button } = await render();
    await set([linux]);
    const block = host.querySelector('#kn-md-linux')!.parentElement!;
    expect(block.classList).toContain('kn-md-section-block_open');
    expect(block.contains(part('edit:linux'))).toBe(true);
    expect(button('kn-markdown-section-edit-linux')).toBeNull();
    expect(button('kn-markdown-section-edit-usage')).not.toBeNull();

    await set([]);
    expect(part('edit:linux')).toBeNull();
    expect(block.isConnected ? block.classList : []).not.toContain('kn-md-section-block_open');
    expect(button('kn-markdown-section-edit-linux')).not.toBeNull();
  });

  it('blocks the sections around and inside an open one, not the others', async () => {
    const { set, button } = await render();
    await set([linux]);
    expect(button('kn-markdown-section-edit-setup')!.getAttribute('aria-disabled')).toBe('true');
    expect(button('kn-markdown-section-edit-usage')!.getAttribute('aria-disabled')).toBeNull();
    // The new section would go inside Setup, under Linux: it waits too.
    expect(button('kn-markdown-section-add-setup')!.getAttribute('aria-disabled')).toBe('true');

    await set([{ key: 'edit:setup', place: 'in', anchor: 'setup', intro: false }]);
    expect(button('kn-markdown-section-edit-usage')!.getAttribute('aria-disabled')).toBeNull();
    expect(button('kn-markdown-section-edit-linux')!.getAttribute('aria-disabled')).toBe('true');
  });

  it("gives the page's headings their ids, not the ones of an editor's preview", async () => {
    const { fixture, host, set } = await render();
    const headings = vi.fn();
    fixture.debugElement.children[0].componentInstance.headings.subscribe(headings);
    await set([linux]);
    fixture.componentInstance.source.set(
      'Intro.\n\n## Setup\n\ntext\n\n### Linux\n\nmore, changed\n\n## Usage\n\nend',
    );
    await fixture.whenStable();
    expect(host.querySelectorAll('#kn-md-linux')).toHaveLength(1);
    expect(host.querySelector('#kn-md-linux')!.closest('.kn-md-part')).toBeNull();
    expect(host.querySelector('.kn-md-part h3')!.id).toBe('');
    expect(headings).toHaveBeenLastCalledWith([
      { id: 'kn-md-setup', text: 'Setup', level: 2 },
      { id: 'kn-md-linux', text: 'Linux', level: 3 },
      { id: 'kn-md-usage', text: 'Usage', level: 2 },
    ]);
  });

  it('keeps an editor, its text and its focus, when the page is rendered again', async () => {
    const { fixture, set, part } = await render();
    await set([linux]);
    const area = part('edit:linux')!.querySelector('textarea')!;
    area.value = 'typed';
    area.focus();
    area.setSelectionRange(2, 2);

    fixture.componentInstance.source.set(
      'Intro, changed.\n\n## Setup\n\ntext\n\n### Linux\n\nmore\n\n## Usage\n\nend',
    );
    await fixture.whenStable();
    expect(part('edit:linux')!.querySelector('textarea')).toBe(area);
    expect(area.value).toBe('typed');
    expect(document.activeElement).toBe(area);
    expect(area.selectionStart).toBe(2);
  });

  it("puts a new section's editor after the section it follows, or at the end", async () => {
    const { host, set, part, button } = await render();
    await set([
      { key: 'add:setup', place: 'after', anchor: 'setup', intro: false },
      { key: 'add:end', place: 'end', anchor: '', intro: false },
    ]);
    const setup = host.querySelector('#kn-md-setup')!.parentElement!;
    expect(setup.nextElementSibling).toBe(part('add:setup'));
    expect(button('kn-markdown-section-add-setup')).toBeNull();
    expect(host.querySelector('.kn-md')!.nextElementSibling).toBe(part('add:end'));
    expect(button('kn-markdown-section-add-end')).toBeNull();
  });
});
