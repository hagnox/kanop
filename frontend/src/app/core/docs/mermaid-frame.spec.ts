// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  MERMAID_LOAD_RETRY_MS,
  MERMAID_RENDER_TIMEOUT_MS,
  MermaidFrame,
  MermaidTimeout,
  MermaidUnavailable,
} from './mermaid-frame';

describe('MermaidFrame', () => {
  let service: MermaidFrame;
  const frame = () => document.querySelector<HTMLIFrameElement>('[data-testid="kn-mermaid-frame"]');
  const fromFrame = (data: unknown) =>
    window.dispatchEvent(new MessageEvent('message', { data, source: frame()!.contentWindow }));
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(MermaidFrame);
  });

  afterEach(() => {
    vi.useRealTimers();
    service.release();
  });

  it('draws in a frame sandboxed to scripts only, out of sight and out of the tab order', async () => {
    const drawing = service.draw('graph TD\nA-->B', { theme: 'dark' });
    const element = frame()!;
    expect(element.getAttribute('sandbox')).toBe('allow-scripts');
    expect(element.getAttribute('aria-hidden')).toBe('true');
    expect(element.tabIndex).toBe(-1);
    expect(element.srcdoc).toContain(
      `src="${new URL('mermaid/mermaid.min.js', document.baseURI)}"`,
    );
    expect(element.srcdoc).toContain(`src="${new URL('mermaid/frame.js', document.baseURI)}"`);

    const post = vi.spyOn(element.contentWindow!, 'postMessage');
    fromFrame({ ready: true });
    await settle();
    expect(post).toHaveBeenCalledWith(
      { id: 1, source: 'graph TD\nA-->B', config: { theme: 'dark' } },
      '*',
    );
    window.dispatchEvent(
      new MessageEvent('message', { data: { id: 1, svg: '<svg>forged</svg>' } }),
    );
    fromFrame({ id: 1, svg: '<svg>drawn</svg>' });
    await expect(drawing).resolves.toBe('<svg>drawn</svg>');

    const next = service.draw('graph LR', {});
    await settle();
    expect(frame()).toBe(element);
    fromFrame({ id: 2, svg: null });
    await expect(next).resolves.toBeNull();
  });

  it('removes a frame that runs past the time limit and opens a new one for the next diagram', async () => {
    vi.useFakeTimers();
    const drawing = service.draw('graph TD', {});
    const first = frame()!;
    fromFrame({ ready: true });
    await vi.advanceTimersByTimeAsync(0);
    const failure = expect(drawing).rejects.toBeInstanceOf(MermaidTimeout);
    await vi.advanceTimersByTimeAsync(MERMAID_RENDER_TIMEOUT_MS);
    await failure;
    expect(first.isConnected).toBe(false);

    const next = service.draw('graph LR', {});
    expect(frame()).not.toBe(first);
    expect(frame()).not.toBeNull();
    service.release();
    await expect(next).rejects.toBeInstanceOf(MermaidUnavailable);
  });

  it('closes a frame that loads another page, and the one released by its caller', async () => {
    const drawing = service.draw('graph TD', {});
    const first = frame()!;
    fromFrame({ ready: true });
    await settle();
    expect(first.isConnected).toBe(true);
    first.dispatchEvent(new Event('load'));
    await expect(drawing).rejects.toBeInstanceOf(MermaidUnavailable);
    expect(first.isConnected).toBe(false);

    const next = service.draw('graph LR', {});
    const second = frame()!;
    fromFrame({ ready: true });
    await settle();
    fromFrame({ id: 2, svg: '<svg/>' });
    await expect(next).resolves.toBe('<svg/>');
    service.release();
    expect(second.isConnected).toBe(false);
  });

  it('refuses diagrams at once for a while after mermaid failed to load', async () => {
    vi.useFakeTimers();
    const drawing = service.draw('graph TD', {});
    fromFrame({ ready: false });
    await expect(drawing).rejects.toBeInstanceOf(MermaidUnavailable);
    expect(frame()).toBeNull();

    await expect(service.draw('graph LR', {})).rejects.toBeInstanceOf(MermaidUnavailable);
    expect(frame()).toBeNull();

    await vi.advanceTimersByTimeAsync(MERMAID_LOAD_RETRY_MS);
    void service.draw('graph LR', {}).catch(() => undefined);
    expect(frame()).not.toBeNull();
    service.release();
  });
});
