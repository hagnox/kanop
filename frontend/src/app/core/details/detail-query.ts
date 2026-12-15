// SPDX-License-Identifier: AGPL-3.0-only
import { PendingTasks, Service, inject } from '@angular/core';
import { Params, Router } from '@angular/router';

/** Tab of the open details panel, next to the item param (`?story=42&tab=comments`). */
export const TAB_PARAM = 'tab';

interface Batch {
  /** Item params: the last change of the batch wins. */
  readonly items: Params;
  /** Last tab written, and whether a change removed it. */
  tab: string | null;
  tabRemoved: boolean;
  push: boolean;
}

/**
 * Writes the details panel query params (`?story=`, `?task=`, `?release=`, `?tab=`...). The
 * changes queued before a navigation starts go out as one navigation: separate ones would each
 * start from the same URL and the last would drop the others (opening a story while a release is
 * shown closes the release and opens the story at once). Navigations run one after the other, and
 * each is compared with the URL left by the previous one when it starts: a change that leaves the
 * URL as it is does not navigate. The tab belongs to the item being opened: a tab removal (the
 * closed item's) does not override the tab written by an item opened in the same batch. The
 * navigation adds a history entry when one of the changes asked for it (an item opened or closed),
 * otherwise it replaces the current one (a tab, a link that cannot be opened).
 */
@Service()
export class DetailQuery {
  private readonly router = inject(Router);
  private readonly tasks = inject(PendingTasks);
  private queued: Batch | null = null;
  private running: Params | null = null;
  private tail: Promise<unknown> = Promise.resolve();

  update(params: Params, push = false): void {
    if (!this.queued) {
      this.queued = { items: {}, tab: null, tabRemoved: false, push: false };
      const done = this.tasks.add();
      this.tail = this.tail
        .then(() => this.navigate())
        .catch(() => undefined)
        .finally(done);
    }
    const batch = this.queued;
    for (const [key, value] of Object.entries(params)) {
      if (key !== TAB_PARAM) {
        batch.items[key] = value ?? null;
      } else if (value == null) {
        batch.tabRemoved = true;
      } else {
        batch.tab = String(value);
      }
    }
    batch.push ||= push;
  }

  /** The value `key` will have once the queued navigations ran. */
  value(key: string): string | null {
    for (const params of [this.queued && paramsOf(this.queued), this.running]) {
      if (params && key in params) {
        return params[key] == null ? null : String(params[key]);
      }
    }
    return this.router.parseUrl(this.router.url).queryParamMap.get(key);
  }

  private navigate(): Promise<unknown> {
    const batch = this.queued;
    this.queued = null;
    if (!batch) {
      return Promise.resolve();
    }
    const queryParams = paramsOf(batch);
    const current = this.router.parseUrl(this.router.url).queryParamMap;
    const unchanged = Object.entries(queryParams).every(
      ([key, value]) => (value == null ? null : String(value)) === current.get(key),
    );
    if (unchanged) {
      return Promise.resolve();
    }
    this.running = queryParams;
    return this.router
      .navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: !batch.push })
      .finally(() => (this.running = null));
  }
}

function paramsOf(batch: Batch): Params {
  const params: Params = { ...batch.items };
  const opening = Object.values(batch.items).some((value) => value !== null);
  if (batch.tab !== null && (opening || !batch.tabRemoved)) {
    params[TAB_PARAM] = batch.tab;
  } else if (batch.tabRemoved) {
    params[TAB_PARAM] = null;
  }
  return params;
}
