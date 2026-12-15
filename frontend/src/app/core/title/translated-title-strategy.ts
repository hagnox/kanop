// SPDX-License-Identifier: AGPL-3.0-only
import { DestroyRef, Service, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { combineLatest, map, of, switchMap } from 'rxjs';
import { Branding } from '../branding/branding';

@Service()
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly transloco = inject(TranslocoService);

  /** The route title's key and the `titleSuffix` data key of a route on the way to it. */
  private readonly keys = signal<readonly string[]>([]);
  readonly detail = signal<string | null>(null);

  constructor() {
    super();
    const translated = toObservable(this.keys).pipe(
      switchMap((keys) =>
        keys.length > 0
          ? combineLatest(keys.map((key) => this.transloco.selectTranslate<string>(key))).pipe(
              map((texts) => texts.join(' · ')),
            )
          : of(null),
      ),
    );
    combineLatest([
      translated,
      toObservable(this.detail),
      toObservable(inject(Branding).productName),
    ])
      .pipe(
        map(([page, detail, name]) => [page, detail, name].filter(Boolean).join(' · ')),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((text) => this.title.setTitle(text));
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const key = this.buildTitle(snapshot);
    if (!key) {
      this.keys.set([]);
      return;
    }
    const suffix = titleSuffix(snapshot.root);
    this.keys.set(suffix ? [key, suffix] : [key]);
  }
}

/**
 * A section names its pages after their sidebar entry and adds its own name once, through the
 * `titleSuffix` data of its route ("Templates · Project settings"), instead of one full title per page.
 */
function titleSuffix(route: ActivatedRouteSnapshot): string | null {
  let suffix: string | null = null;
  for (let level: ActivatedRouteSnapshot | null = route; level; level = level.firstChild) {
    suffix = (level.data['titleSuffix'] as string | undefined) ?? suffix;
  }
  return suffix;
}
