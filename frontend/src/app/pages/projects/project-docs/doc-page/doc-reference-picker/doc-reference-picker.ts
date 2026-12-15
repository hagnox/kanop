// SPDX-License-Identifier: AGPL-3.0-only
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import {
  TuiButton,
  TuiDataList,
  type TuiDialogContext,
  TuiInput,
  TuiLabel,
  TuiLoader,
  TuiTextfield,
} from '@taiga-ui/core';
import { injectContext } from '@taiga-ui/polymorpheus';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { DocTarget } from '../../../../../core/docs/doc-target';
import { SearchApi } from '../../../../../core/global-search/search-api';
import { MIN_SEARCH_LENGTH, SEARCH_DEBOUNCE_MS } from '../../../../../core/search';
import { DocPageNode, DocReference, DocReferenceType } from '../../../../../model/doc';
import { ProjectType } from '../../../../../model/project';
import { SEARCH_GROUPS } from '../../../../../model/search';
import { hitReference, pageReference } from '../doc-references';

export interface DocReferencePickerData {
  target: DocTarget;
  projectType: ProjectType;
  /** The pages of the project or space, searched here without a request (the tree has them all). */
  pages: readonly DocPageNode[];
}

/** Pages shown before the user types, and at most among the matches. */
const PAGES_SHOWN = 8;

interface Group {
  type: DocReferenceType;
  items: DocReference[];
}

type SearchState = 'idle' | 'loading' | 'failed' | 'done';

function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase();
}

/**
 * Finds a page, story, task or feature to cite and answers its reference: pages of the project or
 * space from the tree, the other items through the global search (every project and space the user
 * can read).
 */
@Component({
  imports: [
    FormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiDataList,
    TuiInput,
    TuiLabel,
    TuiLoader,
    TuiTextfield,
  ],
  selector: 'kn-doc-reference-picker',
  styleUrl: './doc-reference-picker.scss',
  templateUrl: './doc-reference-picker.html',
})
export class DocReferencePicker {
  private readonly context =
    injectContext<TuiDialogContext<DocReference, DocReferencePickerData>>();
  private readonly search = inject(SearchApi);
  protected readonly data = this.context.data;
  protected readonly minLength = MIN_SEARCH_LENGTH;
  protected readonly hintKey =
    typeof this.data.target === 'number' ? 'docs.editor.referenceHint' : 'spaces.referenceHint';

  private readonly list = viewChild('list', { read: ElementRef });
  protected readonly query = signal('');
  private readonly term = computed(() => this.query().trim());
  protected readonly tooShort = computed(() => this.term().length < MIN_SEARCH_LENGTH);
  protected readonly state = signal<SearchState>('idle');
  private readonly hits = signal<DocReference[]>([]);

  private readonly pages = computed(() => {
    const term = fold(this.term());
    return this.data.pages
      .filter(
        (page) =>
          term === '' || fold(page.title).includes(term) || page.reference.toLowerCase() === term,
      )
      .slice(0, PAGES_SHOWN)
      .map((page) => pageReference(page, this.data.target, this.data.projectType));
  });

  protected readonly groups = computed<Group[]>(() => {
    const hits = this.tooShort() ? [] : this.hits();
    const pages = this.pages();
    const listed = new Set(pages.map((page) => page.reference));
    const otherPages = hits.filter((hit) => hit.type === 'DOC_PAGE' && !listed.has(hit.reference));
    const groups: Group[] = [{ type: 'DOC_PAGE', items: [...pages, ...otherPages] }];
    for (const type of ['STORY', 'TASK', 'FEATURE'] as const) {
      groups.push({ type, items: hits.filter((hit) => hit.type === type) });
    }
    return groups.filter((group) => group.items.length > 0);
  });

  constructor() {
    toObservable(this.term)
      .pipe(
        debounceTime(SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        switchMap((term) => {
          if (term.length < MIN_SEARCH_LENGTH) {
            this.state.set('idle');
            return of<DocReference[] | null>([]);
          }
          this.state.set('loading');
          return this.search.search(term).pipe(
            map((results) => SEARCH_GROUPS.flatMap((key) => results[key].items).map(hitReference)),
            catchError(() => of(null)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((hits) => {
        this.hits.set(hits ?? []);
        if (!this.tooShort()) {
          this.state.set(hits === null ? 'failed' : 'done');
        }
      });
  }

  /** Arrow down from the search goes to the list, whose options then move with the arrows. */
  protected focusFirst(): void {
    (this.list()?.nativeElement as HTMLElement | undefined)
      ?.querySelector<HTMLElement>('[tuiOption]')
      ?.focus();
  }

  protected pickFirst(): void {
    const first = this.groups()[0]?.items[0];
    if (first) {
      this.pick(first);
    }
  }

  protected pick(reference: DocReference): void {
    this.context.completeWith(reference);
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }
}
