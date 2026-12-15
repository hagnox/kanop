// SPDX-License-Identifier: AGPL-3.0-only
import { DestroyRef, computed, inject, signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { Page } from '../../model/page';
import { apiError } from '../api-error';

export const ADMIN_PAGE_SIZE = 20;

export type PageFetcher<T> = (page: number, size: number) => Observable<Page<T>>;

/** Server-paged list state; create it in an injection context (field initializer). */
export class PagedList<T> {
  readonly items = signal<T[]>([]);
  readonly total = signal(0);
  readonly page = signal(0);
  readonly loading = signal(false);
  readonly failureCode = signal<string | null>(null);
  readonly pages = computed(() => Math.ceil(this.total() / this.size));

  private subscription: Subscription | null = null;

  constructor(
    private readonly fetch: PageFetcher<T>,
    private readonly size = ADMIN_PAGE_SIZE,
  ) {
    inject(DestroyRef).onDestroy(() => this.subscription?.unsubscribe());
  }

  load(page = this.page()): void {
    this.subscription?.unsubscribe();
    this.page.set(page);
    this.loading.set(true);
    this.failureCode.set(null);
    this.subscription = this.fetch(page, this.size).subscribe({
      next: (result) => {
        this.items.set(result.items);
        this.total.set(result.total);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.failureCode.set(apiError(error).code);
      },
    });
  }

  replace(match: (item: T) => boolean, next: T): void {
    this.items.update((items) => items.map((item) => (match(item) ? next : item)));
  }
}
