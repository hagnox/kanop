// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiDropdown, TuiLabel, TuiTextfield } from '@taiga-ui/core';
import { TuiChevron, TuiComboBox, TuiDataListWrapper } from '@taiga-ui/kit';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { ProjectApi } from '../../core/project/project-api';
import { MIN_SEARCH_LENGTH, SEARCH_DEBOUNCE_MS } from '../../core/search';
import { UserSummary } from '../../model/project';
import { userLabel } from '../../model/user';

/**
 * Combo box searching the enabled users (`GET /api/v1/users?query=`) from the second character: the
 * server lists the people of the caller's teams and projects, anyone else only for the exact username.
 * `selected` holds the picked user, null while typing. Setting it to null clears the field.
 */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiChevron,
    TuiComboBox,
    TuiDataListWrapper,
    TuiDropdown,
    TuiLabel,
    TuiTextfield,
  ],
  selector: 'kn-user-search',
  styleUrl: './user-search.scss',
  templateUrl: './user-search.html',
})
export class UserSearch {
  private readonly api = inject(ProjectApi);

  readonly label = input.required<string>();
  readonly testId = input.required<string>();
  /** Users not offered, e.g. those already members. */
  readonly exclude = input<readonly number[]>([]);
  readonly selected = model<UserSummary | null>(null);

  protected readonly control = new FormControl<UserSummary | string | null>(null);
  private readonly results = signal<UserSummary[]>([]);
  private readonly query$ = new Subject<string>();
  protected readonly candidates = computed(() => {
    const excluded = new Set(this.exclude());
    return this.results().filter((user) => !excluded.has(user.id));
  });
  protected readonly stringify = (value: UserSummary | string): string =>
    typeof value === 'string' ? value : userLabel(value);

  constructor() {
    effect(() => {
      if (
        this.selected() === null &&
        this.control.value !== null &&
        typeof this.control.value !== 'string'
      ) {
        this.control.reset(null);
        this.results.set([]);
      }
    });

    this.control.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      if (typeof value === 'string') {
        this.selected.set(null);
        this.query$.next(value);
      } else {
        this.selected.set(value);
      }
    });

    this.query$
      .pipe(
        map((query) => query.trim()),
        debounceTime(SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        switchMap((query) =>
          query.length < MIN_SEARCH_LENGTH
            ? of<UserSummary[]>([])
            : this.api.searchUsers(query).pipe(catchError(() => of<UserSummary[]>([]))),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((users) => this.results.set(users));
  }
}
