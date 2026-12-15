// SPDX-License-Identifier: AGPL-3.0-only
import { HttpErrorResponse } from '@angular/common/http';
import {
  DestroyRef,
  Signal,
  WritableSignal,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { TuiNotificationService } from '@taiga-ui/core';
import { Observable, Subscription, map, take } from 'rxjs';
import { apiError, errorMessage } from '../api-error';
import { DetailQuery, TAB_PARAM } from './detail-query';

export { TAB_PARAM } from './detail-query';
export const STORY_PARAM = 'story';
export const TASK_PARAM = 'task';
export const FEATURE_PARAM = 'feature';

const ID_PATTERN = /^[1-9]\d{0,14}$/;

export interface DetailLinkOptions<T extends string> {
  /** Error code of the notice shown when the linked id cannot be opened. */
  readonly notFound: string;
  /** Tabs of the details panel; the first one is the default and is never written. */
  readonly tabs?: readonly T[];
  /** The page's tab signal, kept equal to `?tab=` while this item is in the URL. */
  readonly tab?: WritableSignal<T>;
}

/** The open item of a details panel as a query param, with its tab. */
export interface DetailLink {
  /** Id in the URL, null when the param is absent or malformed. */
  readonly id: Signal<number | null>;
  /** Writes the item and the current tab into the URL as a new history entry. */
  open(id: number): void;
  /** Removes the item and its tab from the URL as a new history entry. */
  close(): void;
  /** Removes the item and its tab in place: a selection the URL does not keep, a dead link. */
  drop(): void;
  /** Shows the not-found notice (a refused or missing item included), then drops the param. */
  fail(error?: unknown): void;
  /**
   * Reads the linked item `id` and hands it to `found` while the URL still names it: an answer
   * or an error coming once the URL names another item (or none) is ignored, and a new read of
   * this link cancels the previous one. A failed read goes through `fail`.
   */
  resolve<T>(id: number, read: Observable<T>, found: (item: T) => void): void;
  /**
   * Two-way binding with a selection signal, for pages whose details open from a plain id: the
   * URL opens and closes the selection (links, back and forward), the selection writes the URL.
   */
  bind(selected: WritableSignal<number | null>): void;
}

/**
 * Keeps the item shown in a details panel in the URL (`?story=42&tab=comments`), like the legacy
 * routed details: a link opens the item on its tab, opening an item or closing it is a history
 * entry (Back closes the panel, Forward reopens it), a tab switch replaces the entry. A malformed
 * id is reported and dropped; ids the page cannot open go through `fail`. Call it in an injection
 * context.
 */
export function linkDetail<T extends string>(
  param: string,
  options: DetailLinkOptions<T>,
): DetailLink {
  const query = inject(DetailQuery);
  const route = inject(ActivatedRoute);
  const notifications = inject(TuiNotificationService);
  const transloco = inject(TranslocoService);
  const destroyRef = inject(DestroyRef);
  const raw = toSignal(route.queryParamMap.pipe(map((params) => params.get(param))), {
    requireSync: true,
  });
  const linkedTab = toSignal(route.queryParamMap.pipe(map((params) => params.get(TAB_PARAM))), {
    requireSync: true,
  });
  const id = computed(() => idOf(raw()));
  // The URL to come: a navigation queued or running already counts.
  const current = (): string | null => query.value(param);
  const { tabs, tab } = options;
  const tabValue = (): string | null => {
    const value = tab ? untracked(tab) : null;
    return value === null || value === tabs?.[0] ? null : value;
  };
  let reading = Subscription.EMPTY;

  const link: DetailLink = {
    id,
    open: (value) => {
      if (current() !== String(value)) {
        query.update({ [param]: value, [TAB_PARAM]: tabValue() }, true);
      }
    },
    close: () => {
      if (current() !== null) {
        query.update({ [param]: null, [TAB_PARAM]: null }, true);
      }
    },
    drop: () => {
      if (current() !== null) {
        query.update({ [param]: null, [TAB_PARAM]: null });
      }
    },
    fail: (error) => {
      const code = noticeCode(error, options.notFound);
      // A link checked on the first load runs before the translations are loaded.
      transloco
        .selectTranslation()
        .pipe(take(1))
        .subscribe(() =>
          notifications.open(errorMessage(transloco, code), { appearance: 'negative' }).subscribe(),
        );
      link.drop();
    },
    resolve: (value, read, found) => {
      reading.unsubscribe();
      const linked = () => current() === String(value);
      reading = read.pipe(takeUntilDestroyed(destroyRef)).subscribe({
        next: (item) => {
          if (linked()) {
            found(item);
          }
        },
        error: (error: unknown) => {
          if (linked()) {
            link.fail(error);
          }
        },
      });
    },
    bind: (selected) => bindSelection(link, selected),
  };

  effect(() => {
    const value = raw();
    if (value !== null && idOf(value) === null) {
      untracked(() => link.fail());
    }
  });
  if (tabs && tab) {
    const urlTab = (): T => tabs.find((item) => item === linkedTab()) ?? tabs[0];
    effect(() => {
      if (id() !== null) {
        const shown = urlTab();
        untracked(() => tab.set(shown));
      }
    });
    effect(() => {
      const value = tab();
      untracked(() => {
        if (id() !== null && urlTab() !== value) {
          query.update({ [TAB_PARAM]: value === tabs[0] ? null : value });
        }
      });
    });
  }
  return link;
}

function bindSelection(link: DetailLink, selected: WritableSignal<number | null>): void {
  effect(() => {
    const id = link.id();
    untracked(() => selected.set(id));
  });
  // Only changes are written: the first run would otherwise drop a link not applied yet.
  let previous = untracked(selected);
  effect(() => {
    const id = selected();
    if (id === previous) {
      return;
    }
    previous = id;
    untracked(() => (id === null ? link.close() : link.open(id)));
  });
}

/**
 * Refused and missing items get the same notice: a link must not tell an item of another
 * project, or one the user may not read, from an id that does not exist.
 */
function noticeCode(error: unknown, notFound: string): string {
  if (error === undefined) {
    return notFound;
  }
  const { code } = apiError(error);
  const refused =
    error instanceof HttpErrorResponse && (error.status === 403 || error.status === 404);
  return refused || code === 'FORBIDDEN' || code.endsWith('_NOT_FOUND') ? notFound : code;
}

function idOf(value: string | null): number | null {
  if (value === null || !ID_PATTERN.test(value)) {
    return null;
  }
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}
