// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT, Service, inject } from '@angular/core';
import type { MermaidConfig } from 'mermaid';

/** Longest time one diagram may take to draw before its source is shown instead. */
export const MERMAID_RENDER_TIMEOUT_MS = 10_000;

/** Longest time the frame may take to load mermaid. */
export const MERMAID_LOAD_TIMEOUT_MS = 30_000;

/** After a failed load, diagrams are refused at once for this long rather than each waiting. */
export const MERMAID_LOAD_RETRY_MS = 60_000;

/** A diagram that did not finish drawing in time. */
export class MermaidTimeout extends Error {
  constructor() {
    super('The diagram took too long to draw');
  }
}

/** mermaid could not run: the frame did not load it, or left the page it was given. */
export class MermaidUnavailable extends Error {
  constructor() {
    super('The diagram renderer is not available');
  }
}

interface Pending {
  resolve(svg: string | null): void;
  reject(error: unknown): void;
}

/**
 * Runs mermaid in a hidden frame sandboxed to an opaque origin (`public/mermaid/frame.js`): a
 * parser flaw cannot reach the application's document, cookies or storage, and a diagram that
 * does not finish in time is stopped by removing the frame. When the browser runs the frame in the
 * page's process, the limit can only stop work that yields between steps: an endless synchronous
 * loop holds the whole tab until the browser offers to stop it.
 *
 * A frame lives only as long as its caller keeps it (`release`), so code a hostile diagram might
 * start there does not see the diagrams drawn later, and a frame that navigates away is closed.
 */
@Service()
export class MermaidFrame {
  private readonly document = inject(DOCUMENT);
  private frame?: HTMLIFrameElement;
  private ready?: Promise<void>;
  private onReady?: (loaded: boolean) => void;
  private abortReady?: (reason: Error) => void;
  private readonly pending = new Map<number, Pending>();
  private sequence = 0;
  private unavailableUntil = 0;

  /**
   * The SVG mermaid drew, or null when the source does not parse. Rejects with `MermaidTimeout`
   * past the time limit and `MermaidUnavailable` when mermaid cannot run.
   */
  async draw(source: string, config: MermaidConfig): Promise<string | null> {
    await this.open();
    const id = ++this.sequence;
    const window = this.document.defaultView!;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await new Promise<string | null>((resolve, reject) => {
        this.pending.set(id, { resolve, reject });
        timer = window.setTimeout(
          () => this.close(new MermaidTimeout()),
          MERMAID_RENDER_TIMEOUT_MS,
        );
        this.frame!.contentWindow!.postMessage({ id, source, config }, '*');
      });
    } finally {
      window.clearTimeout(timer);
      this.pending.delete(id);
    }
  }

  /** Closes the frame once the caller has nothing more to draw; the next diagram opens a new one. */
  release(): void {
    this.close(new MermaidUnavailable());
  }

  private open(): Promise<void> {
    if (this.ready) {
      return this.ready;
    }
    if (Date.now() < this.unavailableUntil) {
      return Promise.reject(new MermaidUnavailable());
    }
    const window = this.document.defaultView!;
    const frame = this.document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.dataset['testid'] = 'kn-mermaid-frame';
    // Laid out (mermaid measures its labels) but out of sight.
    frame.style.cssText =
      'position:fixed;inset-block-start:0;inset-inline-start:-10000px;inline-size:1200px;' +
      'block-size:800px;border:0;visibility:hidden;pointer-events:none';
    const script = (path: string) =>
      `<script src="${new URL(path, this.document.baseURI).href}"></script>`;
    frame.srcdoc =
      '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
      script('mermaid/mermaid.min.js') +
      script('mermaid/frame.js') +
      '</body></html>';
    let loads = 0;
    // The srcdoc is the only page the frame may show: any later load is the frame navigating.
    frame.addEventListener('load', () => {
      if (++loads > 1 && this.frame === frame) {
        this.close(new MermaidUnavailable());
      }
    });
    this.frame = frame;
    const ready = new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => this.onReady?.(false), MERMAID_LOAD_TIMEOUT_MS);
      const settle = () => {
        window.clearTimeout(timer);
        this.onReady = undefined;
        this.abortReady = undefined;
      };
      this.abortReady = (reason) => {
        settle();
        reject(reason);
      };
      this.onReady = (loaded) => {
        settle();
        if (loaded) {
          resolve();
          return;
        }
        this.unavailableUntil = Date.now() + MERMAID_LOAD_RETRY_MS;
        reject(new MermaidUnavailable());
        this.close(new MermaidUnavailable());
      };
    });
    this.ready = ready;
    window.addEventListener('message', this.receive);
    this.document.body.append(frame);
    return ready;
  }

  private readonly receive = (event: MessageEvent): void => {
    if (!this.frame || event.source !== this.frame.contentWindow) {
      return;
    }
    const data = event.data as { ready?: unknown; id?: unknown; svg?: unknown } | null;
    if (typeof data?.ready === 'boolean') {
      this.onReady?.(data.ready);
    } else if (typeof data?.id === 'number') {
      this.pending.get(data.id)?.resolve(typeof data.svg === 'string' ? data.svg : null);
    }
  };

  private close(reason: Error): void {
    const abortReady = this.abortReady;
    this.document.defaultView?.removeEventListener('message', this.receive);
    this.frame?.remove();
    this.frame = undefined;
    this.ready = undefined;
    this.onReady = undefined;
    this.abortReady = undefined;
    abortReady?.(reason);
    for (const { reject } of this.pending.values()) {
      reject(reason);
    }
    this.pending.clear();
  }
}
