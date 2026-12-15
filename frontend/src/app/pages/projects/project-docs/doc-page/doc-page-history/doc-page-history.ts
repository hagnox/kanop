// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiDialogService,
  TuiDropdown,
  TuiHint,
  TuiLabel,
  TuiNotificationService,
  TuiTextfield,
  TuiTitle,
} from '@taiga-ui/core';
import {
  TuiBadge,
  TuiButtonLoading,
  TuiChevron,
  TuiDataListWrapper,
  TuiSegmented,
  TuiSelect,
  TuiSkeleton,
} from '@taiga-ui/kit';
import { TuiBlockStatus, TuiHeader } from '@taiga-ui/layout';
import { map, of } from 'rxjs';
import { apiError, errorMessage, isGone } from '../../../../../core/api-error';
import { confirmAction } from '../../../../../core/confirm';
import { DocApi } from '../../../../../core/docs/doc-api';
import { DateTimePipe } from '../../../../../core/i18n/date-time-pipe';
import { DocContainer } from '../../../../../core/docs/doc-container';
import { DocTarget } from '../../../../../core/docs/doc-target';
import { DocPageVersionSummary } from '../../../../../model/doc';
import { userName } from '../../../../../model/user';
import { MarkdownView } from '../../../../../shared/markdown-view/markdown-view';
import { NotFoundState } from '../../../../../shared/not-found-state/not-found-state';
import { nodeOf } from '../../doc-tree-model';
import { DocTreeStore } from '../../doc-tree-store';
import { DocVersionDiff } from './doc-version-diff/doc-version-diff';

type Load = 'loading' | 'failed' | 'missing' | 'ready';
export type HistoryView = 'read' | 'changes';
const VIEWS: readonly HistoryView[] = ['read', 'changes'];

/**
 * The version history of a page (route `docs/:pageId/history`): every saved version with its
 * author, one version read as it was, the changes between two versions, and for writers the
 * restore of an old version as a new one. The chosen version, view and comparison are in the
 * address (`version`, `view`, `compare`), so a comparison can be shared as a link.
 */
@Component({
  imports: [
    DateTimePipe,
    DocVersionDiff,
    FormsModule,
    MarkdownView,
    NotFoundState,
    RouterLink,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiHeader,
    TuiHint,
    TuiLabel,
    TuiSegmented,
    TuiSelect,
    TuiSkeleton,
    TuiTextfield,
    TuiTitle,
  ],
  selector: 'kn-doc-page-history',
  styleUrl: './doc-page-history.scss',
  templateUrl: './doc-page-history.html',
})
export class DocPageHistory {
  private readonly api = inject(DocApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly store = inject(DocTreeStore);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  private readonly container = inject(DocContainer);
  protected readonly target = this.store.target;
  protected readonly canWrite = this.container.canWrite;
  protected readonly pageId = toSignal(
    this.route.paramMap.pipe(map((params) => Number(params.get('pageId')))),
    { initialValue: null },
  );
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });

  protected readonly state = signal<Load>('loading');
  protected readonly versions = signal<readonly DocPageVersionSummary[]>([]);
  protected readonly restoring = signal(false);
  protected readonly placeholders = [1, 2, 3];
  protected readonly views = VIEWS;

  protected readonly current = computed(() => this.versions()[0]?.number ?? null);
  protected readonly title = computed(() => {
    const id = this.pageId();
    const node = id === null ? null : this.store.find(id);
    return node?.title ?? this.versions()[0]?.title ?? '';
  });
  protected readonly reference = computed(() => {
    const id = this.pageId();
    return (id === null ? null : this.store.find(id))?.reference ?? '';
  });
  protected readonly backLink = computed(() => this.container.home()?.join('/') ?? '/');
  protected readonly pageLink = computed(() => `${this.backLink()}/${this.pageId()}`);

  protected readonly selected = computed(() => {
    const wanted = Number(this.query().get('version'));
    return this.find(wanted) ?? this.versions()[0] ?? null;
  });
  protected readonly view = computed<HistoryView>(() =>
    this.query().get('view') === 'changes' ? 'changes' : 'read',
  );
  protected readonly viewIndex = computed(() => VIEWS.indexOf(this.view()));
  /** The other side of the comparison: the one asked for, else the previous version. */
  protected readonly compareWith = computed(() => {
    const selected = this.selected();
    if (!selected) {
      return null;
    }
    const wanted = this.find(Number(this.query().get('compare')));
    if (wanted && wanted.number !== selected.number) {
      return wanted;
    }
    const index = this.versions().indexOf(selected);
    return this.versions()[index + 1] ?? this.versions()[index - 1] ?? null;
  });
  protected readonly others = computed(() =>
    this.versions()
      .filter((version) => version.number !== this.selected()?.number)
      .map((version) => version.number),
  );
  protected readonly canRestore = computed(() => {
    const selected = this.selected();
    return this.canWrite() && selected !== null && selected.number !== this.current();
  });

  private readonly translation = toSignal(this.transloco.selectTranslation());
  protected readonly stringifyVersion = computed(() => {
    this.translation();
    return (number: number): string => this.transloco.translate('docs.history.version', { number });
  });

  protected readonly content = rxResource({
    params: () => {
      const target = this.target();
      const pageId = this.pageId();
      const number = this.selected()?.number;
      return target !== null && pageId !== null && number !== undefined && this.view() === 'read'
        ? { target, pageId, number }
        : undefined;
    },
    stream: ({ params }) => this.api.getVersion(params.target, params.pageId, params.number),
  });

  protected readonly diff = rxResource({
    params: () => {
      const target = this.target();
      const pageId = this.pageId();
      const a = this.selected()?.number;
      const b = this.compareWith()?.number;
      return target !== null &&
        pageId !== null &&
        a !== undefined &&
        b !== undefined &&
        this.view() === 'changes'
        ? { target, pageId, from: Math.min(a, b), to: Math.max(a, b) }
        : undefined;
    },
    stream: ({ params }) =>
      this.api.compareVersions(params.target, params.pageId, params.from, params.to),
  });
  protected readonly diffTitles = computed(() => {
    // value() throws once the comparison failed.
    const diff = this.diff.hasValue() ? this.diff.value() : undefined;
    return {
      from: (diff && this.find(diff.from)?.title) ?? '',
      to: (diff && this.find(diff.to)?.title) ?? '',
    };
  });

  constructor() {
    effect(() => {
      const target = this.target();
      const pageId = this.pageId();
      untracked(() => {
        this.versions.set([]);
        if (target !== null && pageId !== null) {
          this.load(target, pageId);
        }
      });
    });
    this.container.onEvents('docPage', (event, target) => {
      if (event.id === null || event.id !== this.pageId()) {
        return;
      }
      if (event.change === 'deleted') {
        this.state.set('missing');
      } else if (event.change === 'updated') {
        this.load(target, event.id, false);
      }
    });
  }

  protected author(version: DocPageVersionSummary): string {
    return version.author
      ? userName(version.author)
      : this.transloco.translate('docs.history.unknownAuthor');
  }

  protected retry(): void {
    const target = this.target();
    const pageId = this.pageId();
    if (target !== null && pageId !== null) {
      this.load(target, pageId);
    }
  }

  protected selectView(index: number): void {
    this.navigate({ view: VIEWS[index] === 'changes' ? 'changes' : null });
  }

  protected selectCompare(number: number | null): void {
    if (number !== null) {
      this.navigate({ compare: number });
    }
  }

  protected restore(): void {
    const version = this.selected();
    const current = this.current();
    const target = this.target();
    const pageId = this.pageId();
    if (!version || current === null || target === null || pageId === null || this.restoring()) {
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'docs.history.restoreTitle',
      'docs.history.restoreContent',
      { version: String(version.number), next: String(current + 1) },
      'docs.history.restore',
    ).subscribe(() => {
      this.restoring.set(true);
      this.api.restoreVersion(target, pageId, version.number, current).subscribe({
        next: (saved) => {
          this.restoring.set(false);
          this.store.upsert(nodeOf(saved));
          // Restoring the content the page already has writes no version.
          const same = saved.version === current;
          this.notifications
            .open(
              this.transloco.translate(
                same ? 'docs.history.restoredSame' : 'docs.history.restored',
                { version: version.number, number: saved.version },
              ),
              { appearance: same ? 'info' : 'positive' },
            )
            .subscribe();
          this.load(target, pageId, false, true);
          this.navigate({ version: null, compare: null, view: null });
        },
        error: (error: unknown) => {
          this.restoring.set(false);
          const code = apiError(error).code;
          this.notifications
            .open(errorMessage(this.transloco, code), {
              appearance: code === 'DOC_PAGE_CONFLICT' ? 'warning' : 'negative',
              label: this.transloco.translate('docs.history.restoreFailed'),
            })
            .subscribe();
          if (isGone(error)) {
            this.state.set('missing');
          } else {
            this.load(target, pageId, false);
          }
        },
      });
    });
  }

  private find(number: number): DocPageVersionSummary | null {
    return this.versions().find((version) => version.number === number) ?? null;
  }

  private navigate(queryParams: Record<string, string | number | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** `focusCurrent`: after a restore, focus goes to the new current version, not to the page body. */
  private load(target: DocTarget, pageId: number, showLoading = true, focusCurrent = false): void {
    if (showLoading) {
      this.state.set('loading');
    }
    this.api.listVersions(target, pageId).subscribe({
      next: (versions) => {
        if (this.pageId() === pageId) {
          this.versions.set(versions);
          this.state.set('ready');
          if (focusCurrent) {
            afterNextRender(() => this.focusCurrent(), { injector: this.injector });
          }
        }
      },
      error: (error: unknown) => {
        if (this.pageId() === pageId && (showLoading || isGone(error))) {
          this.state.set(isGone(error) ? 'missing' : 'failed');
        }
      },
    });
  }

  /**
   * The confirmation dialog keeps its focus trap during its closing animation and pulls the focus
   * back into itself, then hands it to the (removed) Restore button: try again until it sticks.
   */
  private focusCurrent(attempts = 10): void {
    const row = this.host.nativeElement.querySelector<HTMLElement>('.version[aria-current="true"]');
    row?.focus();
    if (row && this.host.nativeElement.ownerDocument.activeElement !== row && attempts > 1) {
      setTimeout(() => this.focusCurrent(attempts - 1), 100);
    }
  }
}
