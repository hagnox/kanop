// SPDX-License-Identifier: AGPL-3.0-only
import { MERMAID_INVALID, MERMAID_MAX_DIAGRAMS } from '../../core/docs/mermaid-renderer';
import { DocReference } from '../../model/doc';
import {
  MarkdownRenderOptions,
  diagramKind,
  diagramTitle,
  headingIds,
  headingSlug,
  mermaidSources,
  headingLines,
  renderMarkdown,
} from './markdown-render';
import { docReference } from '../../core/docs/testing';

const STORY: DocReference = docReference({
  id: 112,
  projectId: 3,
  name: 'Upload a photo',
  state: 'IN_PROGRESS',
});
const TASK: DocReference = {
  ...STORY,
  reference: 'KAN-T5',
  type: 'TASK',
  id: 205,
  name: 'Write the spec',
};

function options(overrides: Partial<MarkdownRenderOptions> = {}): MarkdownRenderOptions {
  return {
    references: [],
    referenceHref: (reference) => `/ref/${reference.reference}`,
    attachmentUrl: null,
    diagrams: new Map(),
    diagramAlt: () => 'Diagram',
    imageMissing: (label) => (label ? `Image not available: ${label}` : 'Image not available'),
    ...overrides,
  };
}

function render(source: string, overrides: Partial<MarkdownRenderOptions> = {}): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = renderMarkdown(source, options(overrides));
  return root;
}

describe('renderMarkdown', () => {
  it('renders headings, emphasis, lists, quotes and rules', () => {
    const root = render(
      '# Title\n\n## Part\n\n**bold** _it_\n\n- a\n- b\n\n1. one\n\n> quote\n\n---',
    );
    expect(root.querySelector('h1')?.textContent).toBe('Title');
    expect(root.querySelector('h2')?.textContent).toBe('Part');
    expect(root.querySelector('strong')?.textContent).toBe('bold');
    expect(root.querySelector('em')?.textContent).toBe('it');
    expect(root.querySelectorAll('ul > li')).toHaveLength(2);
    expect(root.querySelectorAll('ol > li')).toHaveLength(1);
    expect(root.querySelector('blockquote')?.textContent?.trim()).toBe('quote');
    expect(root.querySelector('hr')).not.toBeNull();
  });

  it('renders tables with alignment as classes, never style attributes', () => {
    const root = render('| a | b | c |\n|:-|:-:|-:|\n| 1 | 2 | 3 |');
    const cells = [...root.querySelectorAll('td')];
    expect(cells.map((cell) => cell.textContent)).toEqual(['1', '2', '3']);
    expect(cells.map((cell) => cell.className)).toEqual([
      'kn-md-align-left',
      'kn-md-align-center',
      'kn-md-align-right',
    ]);
    expect(root.querySelector('[style]')).toBeNull();
  });

  it('renders code blocks and inline code as text', () => {
    const root = render('```ts\nconst a = "<b>";\n```\n\nuse `<i>x</i>`');
    expect(root.querySelector('pre > code.language-ts')?.textContent).toBe('const a = "<b>";\n');
    expect(root.querySelector('p > code')?.textContent).toBe('<i>x</i>');
    expect(root.querySelector('b, i')).toBeNull();
  });

  it('opens external links in a new tab without opener or referrer', () => {
    const root = render('[site](https://example.org/a) and https://example.com');
    const links = [...root.querySelectorAll('a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://example.org/a',
      'https://example.com',
    ]);
    for (const link of links) {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow');
    }
  });

  it('keeps mailto, application and anchor links in the same tab', () => {
    const root = render(
      '[mail](mailto:a@b.org) [page](projects/1/backlog) [abs](/projects/2) [here](#part)',
    );
    const links = [...root.querySelectorAll('a')];
    expect(links.map((link) => [link.getAttribute('href'), link.className])).toEqual([
      ['mailto:a@b.org', ''],
      ['projects/1/backlog', 'kn-md-app'],
      ['./projects/2', 'kn-md-app'],
      ['#part', ''],
    ]);
    expect(links.every((link) => !link.hasAttribute('target'))).toBe(true);
  });

  it('treats linkified addresses as external links', () => {
    const root = render('www.example.org and a@b.org');
    const links = [...root.querySelectorAll('a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'http://www.example.org',
      'mailto:a@b.org',
    ]);
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer nofollow');
  });

  it.each(['//evil.example/x', '\\\\evil.example', '/\\evil.example', '\\/evil.example'])(
    'keeps the link %s on the application host',
    (href) => {
      const link = render(`[x](${href})`).querySelector('a');
      const target = link?.getAttribute('href');
      if (target) {
        expect(new URL(target, 'https://app.example/kanop/').host).toBe('app.example');
      }
    },
  );

  it('drops the href of an attachment link without attachment URLs', () => {
    const link = render('[file](attachment:8)').querySelector('a');
    expect(link?.textContent).toBe('file');
    expect(link?.hasAttribute('href')).toBe(false);
  });

  it('keeps an attachment image inside a link', () => {
    const root = render('[![plan](attachment:7)](https://example.org)', {
      attachmentUrl: (id) => `/a/${id}`,
    });
    expect(root.querySelector('a[target="_blank"] > img')?.getAttribute('src')).toBe('/a/7');
  });

  it('links the known references with their name as title', () => {
    const root = render('See KAN-12, then KAN-T5 (and KAN-99).', { references: [STORY, TASK] });
    const links = [...root.querySelectorAll('a.kn-md-ref')] as HTMLAnchorElement[];
    expect(links.map((link) => [link.textContent, link.getAttribute('href'), link.title])).toEqual([
      ['KAN-12', '/ref/KAN-12', 'Upload a photo'],
      ['KAN-T5', '/ref/KAN-T5', 'Write the spec'],
    ]);
    expect(root.textContent?.trim()).toBe('See KAN-12, then KAN-T5 (and KAN-99).');
  });

  it('leaves references in code, in links and inside longer words as text', () => {
    const root = render(
      '`KAN-12`\n\n```\nKAN-12\n```\n\n[KAN-12](https://x.org) KAN-123 XKAN-12 KAN-12a',
      { references: [STORY] },
    );
    expect(root.querySelector('a.kn-md-ref')).toBeNull();
  });

  it('escapes the item name in the title', () => {
    const root = render('KAN-12', {
      references: [{ ...STORY, name: '"><img src=x onerror=alert(1)>' }],
    });
    const link = root.querySelector('a.kn-md-ref')!;
    expect(link.getAttribute('title')).toBe('"><img src=x onerror=alert(1)>');
    expect(root.querySelector('img')).toBeNull();
  });

  it('matches references exactly, longest first, keys with regex characters included', () => {
    const one = { ...STORY, reference: 'K.2-1', name: 'one' };
    const twelve = { ...STORY, reference: 'K.2-12', name: 'twelve' };
    const root = render('K.2-12 K.2-1 kx2-1 k.2-1', {
      references: [one, twelve, { ...STORY, reference: '' }],
    });
    expect([...root.querySelectorAll('a')].map((link) => link.getAttribute('title'))).toEqual([
      'twelve',
      'one',
    ]);
  });

  it('turns attachment images and links into attachment URLs', () => {
    const attachmentUrl = (id: number) => `/api/v1/projects/3/docs/attachments/${id}/content`;
    const root = render('![plan](attachment:7) [file](attachment:8)', { attachmentUrl });
    expect(root.querySelector('img')?.getAttribute('src')).toBe(attachmentUrl(7));
    expect(root.querySelector('img')?.getAttribute('alt')).toBe('plan');
    expect(root.querySelector('a')?.getAttribute('href')).toBe(attachmentUrl(8));
  });

  it('marks the images of draw.io diagrams, and those only', () => {
    const root = render('![flow](attachment:7) ![shot](attachment:8)', {
      attachmentUrl: (id) => `/a/${id}`,
      drawings: new Set([7]),
    });
    const [flow, shot] = Array.from(root.querySelectorAll('img'));
    expect(flow.classList.contains('kn-md-drawing')).toBe(true);
    expect(shot.classList.contains('kn-md-drawing')).toBe(false);
  });

  it('wraps a table in its own scroll container, so the table keeps its role', () => {
    const root = render('| a | b |\n|---|---|\n| 1 | 2 |');
    expect(root.querySelector('div.kn-md-table > table > tbody > tr')).not.toBeNull();
  });

  it('keeps the place of images it cannot show, with their label', () => {
    const root = render('![plan](attachment:7) ![far](https://tracker.example/p.png) ![](x.png)');
    expect(root.querySelector('img')).toBeNull();
    const missing = [...root.querySelectorAll('span.kn-md-image-missing')];
    expect(missing.map((span) => span.textContent)).toEqual([
      'Image not available: plan',
      'Image not available: far',
      'Image not available',
    ]);
  });

  it('draws the mermaid fences that have a diagram, and shows the others as code', () => {
    const drawn = 'graph TD\nA-->B\n';
    const root = render(`\`\`\`mermaid\n${drawn}\`\`\`\n\n\`\`\`mermaid\nbroken\n\`\`\``, {
      diagrams: new Map([[drawn, 'blob:http://localhost/1']]),
    });
    const image = root.querySelector('figure.kn-md-diagram > img');
    expect(image?.getAttribute('src')).toBe('blob:http://localhost/1');
    expect(image?.getAttribute('alt')).toBe('Diagram');
    expect(root.querySelector('pre > code.language-mermaid')?.textContent).toBe('broken\n');
    expect(root.querySelector('.kn-md-diagram-notice')).toBeNull();
  });

  it('puts a notice placeholder before the source of a diagram that could not be drawn', () => {
    const root = render('```mermaid\nbroken\n```', {
      diagrams: new Map([['broken\n', MERMAID_INVALID]]),
    });
    const failed = root.querySelector('.kn-md-diagram-failed')!;
    expect(failed.firstElementChild?.className).toBe(
      'kn-md-diagram-notice kn-md-diagram-notice-invalid',
    );
    expect(failed.firstElementChild?.childNodes).toHaveLength(0);
    expect(failed.querySelector('pre > code.language-mermaid')?.textContent).toBe('broken\n');
    expect(root.querySelector('img')).toBeNull();
  });
});

describe('diagram text alternatives', () => {
  it('reads the title and description a diagram gives itself', () => {
    expect(diagramTitle('flowchart TD\n  accTitle: Payment states\n  A --> B')).toBe(
      'Payment states',
    );
    expect(diagramTitle('pie\naccTitle: Bugs\naccDescr: Bugs per component\n"a": 1')).toBe(
      'Bugs. Bugs per component',
    );
    expect(diagramTitle('flowchart TD\n  A --> B')).toBeNull();
  });

  it('tells the kind of a diagram after its front matter and comments', () => {
    expect(diagramKind('graph LR\nA-->B')).toBe('flowchart');
    expect(diagramKind('---\ntitle: x\n---\n%% note\n\nsequenceDiagram\nA->>B: hi')).toBe(
      'sequence',
    );
    expect(diagramKind('stateDiagram-v2\n[*] --> A')).toBe('state');
    expect(diagramKind('erDiagram\nA ||--o{ B : has')).toBe('entity');
    expect(diagramKind('quadrantChart\n')).toBeNull();
  });

  it('gives each drawn diagram the alternative text of its source', () => {
    const first = 'graph TD\nA-->B\n';
    const second = 'pie\n"a": 1\n';
    const root = render(`\`\`\`mermaid\n${first}\`\`\`\n\n\`\`\`mermaid\n${second}\`\`\``, {
      diagrams: new Map([
        [first, 'blob:http://localhost/1'],
        [second, 'blob:http://localhost/2'],
      ]),
      diagramAlt: (source) => diagramKind(source) ?? 'Diagram',
    });
    expect([...root.querySelectorAll('img')].map((image) => image.getAttribute('alt'))).toEqual([
      'flowchart',
      'pie',
    ]);
  });
});

describe('XSS corpus', () => {
  const corpus = [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<a href="javascript:alert(1)">x</a>',
    '<iframe src="https://evil.example"></iframe>',
    '<svg onload=alert(1)><circle r="1"/></svg>',
    '<div style="background:url(javascript:alert(1))">x</div>',
    '[x](javascript:alert(1))',
    '[x](JaVaScRiPt:alert(1))',
    '[x](  javascript:alert(1) )',
    '[x](java\tscript:alert(1))',
    '[x](&#106;avascript:alert(1))',
    '[x](vbscript:msgbox(1))',
    '[x](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
    '[x](file:///etc/passwd)',
    '<javascript:alert(1)>',
    '![x](javascript:alert(1))',
    '![x](data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+)',
    '![x](data:image/png;base64,iVBORw0KGgo=)',
    '![x" onerror="alert(1)](attachment:1)',
    '[x](https://ok.example "t\\" onmouseover=\\"alert(1)")',
    '[<img src=x onerror=alert(1)>](https://ok.example)',
    '**<script>alert(1)</script>**',
    '> <b onclick="alert(1)">quote</b>',
    '| <svg/onload=alert(1)> |\n|---|\n| <img src=x onerror=alert(1)> |',
    '```html\n</code></pre><script>alert(1)</script>\n```',
    '```mermaid" onload="alert(1)\nx\n```',
    '`<style>*{display:none}</style>`',
    '<details open ontoggle=alert(1)>',
    '<math><mi xlink:href="javascript:alert(1)">x</mi></math>',
    '[x](attachment:1 "a") <form action="javascript:alert(1)"><button>go</button></form>',
  ];
  const allowedTags = new Set([
    'A',
    'P',
    'EM',
    'STRONG',
    'S',
    'CODE',
    'PRE',
    'BLOCKQUOTE',
    'UL',
    'OL',
    'LI',
    'HR',
    'BR',
    'H1',
    'H2',
    'H3',
    'H4',
    'H5',
    'H6',
    // the scroll container of a table
    'DIV',
    'TABLE',
    'THEAD',
    'TBODY',
    'TR',
    'TH',
    'TD',
    'IMG',
    'FIGURE',
  ]);
  const allowedAttributes = new Set(['href', 'title', 'class', 'target', 'rel', 'src', 'alt']);
  const safeUrl = /^(?:https?:|mailto:|blob:|\/api\/|#|[^:]*$)/i;

  it.each(corpus)('neutralises %s', (source) => {
    const root = render(source, { attachmentUrl: (id) => `/api/v1/attachments/${id}/content` });
    for (const element of root.querySelectorAll('*')) {
      expect(allowedTags).toContain(element.tagName);
      for (const attribute of element.attributes) {
        expect(allowedAttributes).toContain(attribute.name);
        if (attribute.name === 'href' || attribute.name === 'src') {
          expect(attribute.value).toMatch(safeUrl);
        }
      }
    }
  });
});

describe('mermaidSources', () => {
  it('lists distinct mermaid fences only', () => {
    const fence = (lang: string, body: string) => `\`\`\`${lang}\n${body}\n\`\`\`\n\n`;
    const source =
      fence('mermaid', 'a') + fence('ts', 'b') + fence('Mermaid', 'c') + fence('mermaid', 'a');
    expect(mermaidSources(source)).toEqual(['a\n', 'c\n']);
  });

  it('stops at the per-page limit', () => {
    const source = Array.from(
      { length: MERMAID_MAX_DIAGRAMS + 5 },
      (_, i) => `\`\`\`mermaid\n${i}\n\`\`\``,
    ).join('\n\n');
    expect(mermaidSources(source)).toHaveLength(MERMAID_MAX_DIAGRAMS);
  });
});

describe('heading anchors', () => {
  it('builds lower-case slugs of letters, digits and dashes', () => {
    expect(headingSlug(' Été 2026: plan & risques! ')).toBe('été-2026-plan-risques');
  });

  it('prefixes the ids and numbers the repeated ones', () => {
    expect(headingIds(['Intro', 'Intro', '!!', 'location'])).toEqual([
      'kn-md-intro',
      'kn-md-intro-1',
      'kn-md-section',
      'kn-md-location',
    ]);
  });
});

describe('headingLines', () => {
  it('gives the first source line of each rendered heading, not of a heading in code', () => {
    const source = [
      '# A',
      '',
      'text',
      '',
      '```',
      '# code',
      '```',
      '',
      '> ## B',
      '',
      'C',
      '---',
      '',
    ];
    expect(headingLines(source.join('\n'))).toEqual([0, 8, 10]);
  });
});
