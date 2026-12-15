// SPDX-License-Identifier: AGPL-3.0-only
import { afterEach, vi } from 'vitest';

// jsdom has no matchMedia, which Taiga UI reads at startup.
if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string): MediaQueryList =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }) as MediaQueryList,
  });
}

// jsdom has no element scrolling, which the Taiga chip input calls once its value changes.
if (!Element.prototype.scrollTo) {
  Element.prototype.scrollTo = () => undefined;
}

// The first test of a heavy page spec pays the TestBed and Taiga compilation, under coverage
// instrumentation in the Maven build: past 1000 tests it went over Vitest's 5 s default and failed
// the build although each file passes alone.
vi.setConfig({ testTimeout: 15_000 });

// Spec files can share one jsdom: a stored preference such as Taiga's dark mode must not reach
// the next test.
afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
