// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiCheckbox,
  type TuiDialogContext,
  TuiDropdown,
  TuiHint,
  TuiInput,
  TuiLabel,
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
import { TuiBlockStatus } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { apiError, errorMessage } from '../../../core/api-error';
import { IssueImportApi } from '../../../core/scm/issue-import-api';
import { shownLabels } from '../../../core/scm/issue-import';
import { safeUrl } from '../../../core/scm/dev-links';
import { ScmApi } from '../../../core/scm/scm-api';
import { ClampHint } from '../../../shared/clamp-hint/clamp-hint';
import {
  FORGE_ICON,
  ForgeIssue,
  ForgeIssuePage,
  ISSUES_PER_PAGE,
  ISSUE_STATE_FILTERS,
  IssueImportResult,
  IssueStateFilter,
  MAX_ISSUES_PER_IMPORT,
  ScmRepository,
} from '../../../model/scm';

export interface IssueImportData {
  projectId: number;
  pkey: string;
}

/**
 * "Import from forge": pick a linked repository, browse its issues page by page (state and label
 * filters) and import the chosen ones as sandbox stories. The selection survives paging and filters,
 * not a change of repository. Issue texts come from the forge and are only interpolated as text.
 */
@Component({
  imports: [
    ClampHint,
    FormsModule,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiCheckbox,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiHint,
    TuiInput,
    TuiLabel,
    TuiSegmented,
    TuiSelect,
    TuiSkeleton,
  ],
  selector: 'kn-issue-import-dialog',
  styleUrl: './issue-import-dialog.scss',
  templateUrl: './issue-import-dialog.html',
})
export class IssueImportDialog {
  private readonly scm = inject(ScmApi);
  private readonly api = inject(IssueImportApi);
  private readonly transloco = inject(TranslocoService);
  private readonly context =
    injectContext<TuiDialogContext<IssueImportResult[], IssueImportData>>();
  protected readonly data = this.context.data;

  protected readonly states = ISSUE_STATE_FILTERS;
  protected readonly forgeIcon = FORGE_ICON;
  protected readonly max = MAX_ISSUES_PER_IMPORT;
  protected readonly placeholders = [1, 2, 3, 4, 5];

  protected readonly repositories = signal<ScmRepository[] | null>(null);
  protected readonly repositoriesFailed = signal(false);
  protected readonly repositoryId = signal<number | null>(null);
  protected readonly state = signal<IssueStateFilter>('OPEN');
  protected readonly labelInput = signal('');
  protected readonly label = signal<string | null>(null);
  protected readonly page = signal(1);
  // The server reads smaller pages when the forge answer is too large; paging then follows its size.
  private readonly perPage = signal(ISSUES_PER_PAGE);
  protected readonly result = signal<ForgeIssuePage | null>(null);
  protected readonly loading = signal(false);
  protected readonly errorCode = signal<string | null>(null);
  protected readonly selected = signal<ReadonlyMap<number, ForgeIssue>>(new Map());
  protected readonly importing = signal(false);
  protected readonly importError = signal<string | null>(null);

  protected readonly repositoryIds = computed(() =>
    (this.repositories() ?? []).map(({ id }) => id),
  );
  protected readonly repositoryLabel = computed(() => {
    const byId = new Map(
      (this.repositories() ?? []).map((repository) => [repository.id, repository]),
    );
    return (id: number): string => byId.get(id)?.fullPath ?? '';
  });
  protected readonly stateIndex = computed(() => this.states.indexOf(this.state()));
  protected readonly issues = computed(() => this.result()?.items ?? []);
  protected readonly selectedCount = computed(() => this.selected().size);
  protected readonly full = computed(() => this.selectedCount() >= this.max);

  constructor() {
    this.scm.repositories(this.data.projectId).subscribe({
      next: (repositories) => {
        this.repositories.set(repositories);
        if (repositories.length > 0) {
          this.chooseRepository(repositories[0].id);
        }
      },
      error: () => this.repositoriesFailed.set(true),
    });
  }

  protected chooseRepository(id: number | null): void {
    if (id === null || id === this.repositoryId()) {
      return;
    }
    this.repositoryId.set(id);
    this.selected.set(new Map());
    this.restart();
  }

  protected chooseState(index: number): void {
    const state = this.states[index];
    if (state === undefined || state === this.state()) {
      return;
    }
    this.state.set(state);
    this.restart();
  }

  protected applyLabel(): void {
    const label = this.labelInput().trim() || null;
    if (label === this.label()) {
      return;
    }
    this.label.set(label);
    this.restart();
  }

  private restart(): void {
    this.page.set(1);
    this.perPage.set(ISSUES_PER_PAGE);
    this.load();
  }

  protected previous(): void {
    if (this.page() > 1) {
      this.page.update((page) => page - 1);
      this.load();
    }
  }

  protected next(): void {
    if (this.result()?.hasMore) {
      this.page.update((page) => page + 1);
      this.load();
    }
  }

  protected load(): void {
    const repositoryId = this.repositoryId();
    if (repositoryId === null) {
      return;
    }
    this.loading.set(true);
    this.errorCode.set(null);
    this.api
      .list(this.data.projectId, repositoryId, {
        state: this.state(),
        label: this.label(),
        page: this.page(),
        perPage: this.perPage(),
      })
      .subscribe({
        next: (page) => {
          if (repositoryId !== this.repositoryId()) {
            return;
          }
          this.result.set(page);
          this.page.set(page.page);
          this.perPage.set(page.perPage);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.result.set(null);
          this.loading.set(false);
          this.errorCode.set(apiError(error).code);
        },
      });
  }

  protected isSelected(issue: ForgeIssue): boolean {
    return this.selected().has(issue.number);
  }

  /** An imported issue cannot be chosen again; past the cap only unchecking is possible. */
  protected isDisabled(issue: ForgeIssue): boolean {
    return issue.story !== null || (this.full() && !this.isSelected(issue));
  }

  protected toggle(issue: ForgeIssue, checked: boolean): void {
    const selected = new Map(this.selected());
    if (checked) {
      selected.set(issue.number, issue);
    } else {
      selected.delete(issue.number);
    }
    this.selected.set(selected);
    this.importError.set(null);
  }

  protected labels(issue: ForgeIssue): { shown: string[]; more: number } {
    return shownLabels(issue);
  }

  protected url(issue: ForgeIssue): string | null {
    return safeUrl(issue.url);
  }

  protected storyKey(issue: ForgeIssue): string {
    return issue.story === null ? '' : `${this.data.pkey}-${issue.story.uid}`;
  }

  protected errorText(code: string): string {
    return errorMessage(this.transloco, code);
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected submit(): void {
    const repositoryId = this.repositoryId();
    if (repositoryId === null || this.selectedCount() === 0 || this.importing()) {
      return;
    }
    this.importing.set(true);
    this.importError.set(null);
    this.api.import(this.data.projectId, repositoryId, [...this.selected().keys()]).subscribe({
      next: (results) => this.context.completeWith(results),
      error: (error: unknown) => {
        this.importing.set(false);
        this.importError.set(errorMessage(this.transloco, apiError(error).code));
      },
    });
  }
}
