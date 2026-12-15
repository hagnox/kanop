// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type { MermaidConfig } from 'mermaid';
import { MermaidFrame, MermaidTimeout, MermaidUnavailable } from './mermaid-frame';
import {
  MERMAID_INVALID,
  MERMAID_LIGHT_VARIABLES,
  MERMAID_TIMEOUT,
  MERMAID_UNAVAILABLE,
  MermaidRenderer,
} from './mermaid-renderer';

// jsdom does no layout: mermaid measures every label with these.
function stubSvgLayout(): void {
  const proto = SVGElement.prototype as unknown as Record<string, unknown>;
  proto['getBBox'] ??= function (this: SVGElement) {
    const length = (this.textContent ?? '').length;
    return { x: 0, y: 0, width: 8 * length + 10, height: 16 };
  };
  proto['getComputedTextLength'] ??= function (this: SVGElement) {
    return 8 * (this.textContent ?? '').length;
  };
}

// jsdom cannot run the sandboxed frame: the same mermaid runs in the test document instead, with
// the configuration the renderer sends.
class InlineFrame {
  private sequence = 0;
  readonly release = vi.fn();
  readonly draw = vi.fn(async (source: string, config: MermaidConfig): Promise<string | null> => {
    const { default: mermaid } = await import('mermaid');
    try {
      mermaid.initialize(config);
      return (await mermaid.render(`kn-test-${++this.sequence}`, source)).svg;
    } catch {
      return null;
    }
  });
}

describe('MermaidRenderer', () => {
  let renderer: MermaidRenderer;
  let frame: InlineFrame;
  const images = new Map<string, Blob>();
  let revoked: string[];
  let urls = 0;

  beforeAll(async () => {
    stubSvgLayout();
    // Loading mermaid takes seconds when the whole suite runs in parallel: pay it once here
    // rather than in the first test's timeout.
    await import('mermaid');
  }, 120_000);

  beforeEach(() => {
    images.clear();
    revoked = [];
    URL.createObjectURL = (blob: Blob) => {
      const url = `blob:test/${++urls}`;
      images.set(url, blob);
      return url;
    };
    URL.revokeObjectURL = (url: string) => {
      revoked.push(url);
    };
    frame = new InlineFrame();
    TestBed.configureTestingModule({ providers: [{ provide: MermaidFrame, useValue: frame }] });
    renderer = TestBed.inject(MermaidRenderer);
  });

  async function svgOf(url: unknown): Promise<string> {
    expect(url).toMatch(/^blob:/);
    const blob = images.get(url as string)!;
    expect(blob.type).toBe('image/svg+xml');
    return blob.text();
  }

  function parse(svg: string): Document {
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    expect(document.querySelector('parsererror')).toBeNull();
    return document;
  }

  it('renders a flowchart as a well-formed SVG image with an intrinsic size', async () => {
    const svg = await svgOf(await renderer.render('flowchart TD\n  A[Start] --> B[Done]', 'light'));
    const root = parse(svg).documentElement;
    expect(root.localName).toBe('svg');
    expect(root.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(Number(root.getAttribute('width'))).toBeGreaterThan(0);
    expect(Number(root.getAttribute('height'))).toBeGreaterThan(0);
    expect(root.getAttribute('style') ?? '').not.toContain('max-width');
    expect(svg).toContain('Start');
    expect(svg).not.toContain('foreignObject');
  });

  it('renders a sequence diagram', async () => {
    const svg = await svgOf(
      await renderer.render('sequenceDiagram\n  Alice->>Bob: Hello\n  Bob-->>Alice: Hi', 'light'),
    );
    parse(svg);
    expect(svg).toContain('Alice');
    expect(svg).toContain('Hello');
  });

  it('renders a gantt chart', async () => {
    const source = [
      'gantt',
      '  dateFormat YYYY-MM-DD',
      '  title Release',
      '  section Build',
      '  Design :a1, 2026-01-01, 3d',
      '  Code :after a1, 5d',
    ].join('\n');
    const svg = await svgOf(await renderer.render(source, 'light'));
    parse(svg);
    expect(svg).toContain('Design');
  });

  it('neutralises click handlers, javascript links and scripts in labels', async () => {
    const source = [
      'flowchart LR',
      '  A["<script>alert(1)</script>"] --> B["<img src=x onerror=alert(2)>"]',
      '  C[Link] --> D[Call]',
      '  click C href "javascript:alert(3)"',
      '  click D callback "Tooltip"',
    ].join('\n');
    const svg = await svgOf(await renderer.render(source, 'light'));
    const document = parse(svg);
    expect(document.querySelector('script, foreignObject, img')).toBeNull();
    expect(svg.toLowerCase()).not.toContain('javascript:');
    expect(svg).not.toMatch(/\son[a-z]+=/i);
  });

  // Does not rely on mermaid's strict mode: the SVG it would return is replaced by a hostile one.
  it('purifies a hostile SVG returned by mermaid', async () => {
    const hostile = [
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"',
      ' viewBox="0 0 200 100" onload="alert(1)">',
      '<script>alert(2)</script>',
      '<foreignObject width="100" height="50"><div xmlns="http://www.w3.org/1999/xhtml">',
      '<img src="x" onerror="alert(3)"/><iframe src="https://evil.example"></iframe></div></foreignObject>',
      '<a href="javascript:alert(4)"><text x="10" y="20">first</text></a>',
      '<a xlink:href="javascript:alert(5)"><text x="10" y="40">second</text></a>',
      '<rect width="10" height="10" onclick="alert(6)" onmouseover="alert(7)"/>',
      '<animate attributeName="href" to="javascript:alert(8)"/>',
      '<set attributeName="onload" to="alert(9)"/>',
      '<use href="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="/>',
      '<image href="https://tracker.example/pixel.png" width="1" height="1"/>',
      '</svg>',
    ].join('');
    const { default: mermaid } = await import('mermaid');
    const render = vi.spyOn(mermaid, 'render').mockResolvedValue({
      svg: hostile,
      diagramType: 'flowchart',
    } as Awaited<ReturnType<typeof mermaid.render>>);
    try {
      const svg = await svgOf(await renderer.render('flowchart TD\n  hostile --> svg', 'light'));
      const root = parse(svg).documentElement;
      expect(render).toHaveBeenCalledOnce();
      expect(root.localName).toBe('svg');
      expect(root.getAttribute('width')).toBe('200');
      expect(root.querySelector('script, foreignObject, iframe, img, animate, set')).toBeNull();
      expect(svg).not.toMatch(/\son[a-z]+=/i);
      expect(svg.toLowerCase()).not.toContain('javascript:');
      expect(svg).not.toContain('data:');
      expect(svg).not.toContain('evil.example');
      expect([...root.querySelectorAll('text')].map((text) => text.textContent)).toEqual([
        'first',
        'second',
      ]);
    } finally {
      render.mockRestore();
    }
  });

  it('keeps labels as SVG text and its own security when a directive asks otherwise', async () => {
    const source = [
      '%%{init: {"securityLevel": "loose", "htmlLabels": true, "flowchart": {"htmlLabels": true}, "theme": "forest"}}%%',
      'flowchart TD',
      '  A[Start] --> B[Done]',
      '  click A href "javascript:alert(1)"',
    ].join('\n');
    const svg = await svgOf(await renderer.render(source, 'light'));
    const labels = [...parse(svg).querySelectorAll('text')].map((text) => text.textContent);
    expect(labels.join(' ')).toContain('Start');
    expect(svg).not.toContain('foreignObject');
    expect(svg.toLowerCase()).not.toContain('javascript:');
    // forest theme node fill
    expect(svg).not.toContain('#cde498');
  });

  it('answers invalid for a syntax error and renders the next diagram normally', async () => {
    await expect(renderer.render('flowchart TD\n  A -->', 'light')).resolves.toBe(MERMAID_INVALID);
    await expect(renderer.render('not a diagram at all', 'light')).resolves.toBe(MERMAID_INVALID);
    await svgOf(await renderer.render('flowchart TD\n  A --> B', 'light'));
  });

  it('answers timeout for a diagram the frame stopped, and tries it again next time', async () => {
    frame.draw.mockRejectedValueOnce(new MermaidTimeout());
    const source = 'flowchart TD\n  Slow --> B';
    await expect(renderer.render(source, 'light')).resolves.toBe(MERMAID_TIMEOUT);
    await svgOf(await renderer.render(source, 'light'));
  });

  it('answers unavailable when mermaid cannot run', async () => {
    frame.draw.mockRejectedValueOnce(new MermaidUnavailable());
    await expect(renderer.render('flowchart TD\n  Off --> B', 'light')).resolves.toBe(
      MERMAID_UNAVAILABLE,
    );
  });

  it('releases the frame once nothing is left to draw', async () => {
    const first = renderer.render('flowchart TD\n  R1 --> B', 'light');
    const second = renderer.render('flowchart TD\n  R2 --> B', 'light');
    await first;
    expect(frame.release).not.toHaveBeenCalled();
    await second;
    expect(frame.release).toHaveBeenCalledOnce();
  });

  it('renders the dark theme separately and reuses each image', async () => {
    const source = 'flowchart TD\n  A --> B';
    const [light, dark, again] = await Promise.all([
      renderer.render(source, 'light'),
      renderer.render(source, 'dark'),
      renderer.render(source, 'light'),
    ]);
    expect(light).not.toBe(dark);
    expect(again).toBe(light);
    expect(await svgOf(dark)).not.toBe(await svgOf(light));
    await expect(renderer.render(source, 'dark')).resolves.toBe(dark);
    expect(images.size).toBe(2);
  });

  it('draws the light theme in the Taiga colours with a system font, labels on the page colour', async () => {
    const svg = await svgOf(await renderer.render('flowchart LR\n  A -->|yes| B', 'light'));
    expect(svg).toContain(MERMAID_LIGHT_VARIABLES.primaryColor);
    expect(svg).toContain(MERMAID_LIGHT_VARIABLES.edgeLabelBackground);
    expect(svg).toContain('system-ui');
    // mermaid's default lavender node fill and trebuchet font
    expect(svg.toLowerCase()).not.toContain('#ececff');
    expect(svg.toLowerCase()).not.toContain('trebuchet');
  });

  it('revokes the least recently used image past twice the page limit', async () => {
    const first = await renderer.render('flowchart TD\n  N0 --> M', 'light');
    for (let i = 1; i <= 100; i++) {
      await renderer.render(`flowchart TD\n  N${i} --> M`, 'light');
    }
    expect(revoked).toEqual([first]);
  }, 60_000);
});
