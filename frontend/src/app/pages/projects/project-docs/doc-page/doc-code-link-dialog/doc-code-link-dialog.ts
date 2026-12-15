// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  type TuiDialogContext,
  TuiDialogService,
  TuiDropdown,
  TuiError,
  TuiHint,
  TuiLabel,
  TuiTextfield,
} from '@taiga-ui/core';
import {
  TuiButtonLoading,
  TuiChevron,
  TuiDataListWrapper,
  TuiInputChip,
  TuiSelect,
} from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { injectContext } from '@taiga-ui/polymorpheus';
import { Observable, startWith } from 'rxjs';
import { apiError, errorMessage } from '../../../../../core/api-error';
import { confirmAction } from '../../../../../core/confirm';
import { guardDiscard } from '../../../../../core/discard-guard';
import { DocApi } from '../../../../../core/docs/doc-api';
import { ScmApi } from '../../../../../core/scm/scm-api';
import {
  DOC_CODE_LINK_MAX_PATH_LENGTH,
  DOC_CODE_LINK_MAX_PATHS,
  DocPageCodeLink,
} from '../../../../../model/doc';
import { CHANGED_FILES_FORGES, ScmRepository, ScmType } from '../../../../../model/scm';
import { RepositoryOption } from '../../../../../shared/repository-option/repository-option';

export interface DocCodeLinkDialogData {
  projectId: number;
  pageId: number;
  link: DocPageCodeLink;
}

/** What the dialog leaves: the saved link, or null once the link is removed. */
export type DocCodeLinkResult = DocPageCodeLink | null;

type PathsProblem = 'required' | 'maxPaths' | 'maxLength';

/** The first rule the paths break, or null. */
export function pathsProblem(paths: readonly string[]): PathsProblem | null {
  if (paths.length === 0) {
    return 'required';
  }
  if (paths.length > DOC_CODE_LINK_MAX_PATHS) {
    return 'maxPaths';
  }
  return paths.some((path) => path.length > DOC_CODE_LINK_MAX_PATH_LENGTH) ? 'maxLength' : null;
}

/** The field a refusal is shown under; any other code shows under the paths. */
const FIELD_ERRORS: Record<string, 'repository' | 'paths'> = {
  SCM_REPOSITORY_NOT_FOUND: 'repository',
  SCM_CHANGED_FILES_UNSUPPORTED: 'repository',
  VALIDATION_ERROR: 'paths',
};

/**
 * Links a page to a repository of the project and to paths in it, or changes or removes that
 * link. It saves itself, so a refusal shows next to its field and the dialog stays open.
 */
@Component({
  imports: [
    ReactiveFormsModule,
    RepositoryOption,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiHint,
    TuiInputChip,
    TuiLabel,
    TuiSelect,
    TuiTextfield,
  ],
  selector: 'kn-doc-code-link-dialog',
  styleUrl: './doc-code-link-dialog.scss',
  templateUrl: './doc-code-link-dialog.html',
})
export class DocCodeLinkDialog {
  private readonly context =
    injectContext<TuiDialogContext<DocCodeLinkResult, DocCodeLinkDialogData>>();
  private readonly api = inject(DocApi);
  private readonly scm = inject(ScmApi);
  private readonly dialogs = inject(TuiDialogService);
  private readonly transloco = inject(TranslocoService);
  protected readonly data = this.context.data;
  protected readonly linked = this.data.link.repositoryId !== null;

  protected readonly repositories = signal<ScmRepository[] | null>(null);
  protected readonly repositoryIds = computed(() =>
    (this.repositories() ?? [])
      .filter((repository) => CHANGED_FILES_FORGES.includes(repository.type))
      .map((repository) => repository.id),
  );
  protected readonly form = new FormGroup({
    repositoryId: new FormControl<number | null>(this.data.link.repositoryId, {
      validators: [Validators.required],
    }),
    paths: new FormControl<string[]>([...this.data.link.paths], { nonNullable: true }),
  });
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly removing = signal(false);
  private readonly serverError = signal<{ field: 'repository' | 'paths'; text: string } | null>(
    null,
  );
  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  protected readonly repositoryError = computed(() => {
    this.values();
    const server = this.serverError();
    if (server?.field === 'repository') {
      return server.text;
    }
    return this.submitted() && this.form.controls.repositoryId.value === null
      ? this.transloco.translate('docs.codeLink.errors.repository')
      : null;
  });
  protected readonly pathsError = computed(() => {
    this.values();
    const server = this.serverError();
    if (server?.field === 'paths') {
      return server.text;
    }
    const problem = pathsProblem(this.form.controls.paths.value);
    if (problem === null || (problem === 'required' && !this.submitted())) {
      return null;
    }
    return this.transloco.translate(`docs.codeLink.errors.${problem}`, {
      max: problem === 'maxPaths' ? DOC_CODE_LINK_MAX_PATHS : DOC_CODE_LINK_MAX_PATH_LENGTH,
    });
  });

  /** The linked repository keeps its name while the list loads, or if it left the project. */
  protected readonly repositoryLabel = computed(() => {
    const names = new Map((this.repositories() ?? []).map(({ id, fullPath }) => [id, fullPath]));
    const { repositoryId, repositoryPath } = this.data.link;
    return (id: number | null): string =>
      id === null ? '' : (names.get(id) ?? (id === repositoryId ? (repositoryPath ?? '') : ''));
  });

  protected repositoryType(id: number): ScmType | null {
    return this.repositories()?.find((repository) => repository.id === id)?.type ?? null;
  }

  constructor() {
    guardDiscard(this.context, () => this.form.dirty && !this.saving() && !this.removing());
    this.scm.repositories(this.data.projectId).subscribe({
      next: (repositories) => this.repositories.set(repositories),
      error: () => this.repositories.set([]),
    });
    this.form.valueChanges.subscribe(() => this.serverError.set(null));
  }

  protected cancel(): void {
    this.context.$implicit.complete();
  }

  protected save(): void {
    this.submitted.set(true);
    const { repositoryId, paths } = this.form.getRawValue();
    if (repositoryId === null || pathsProblem(paths) !== null || this.busy()) {
      return;
    }
    this.saving.set(true);
    this.finish(
      this.api.setCodeLink(this.data.projectId, this.data.pageId, { repositoryId, paths }),
    );
  }

  protected remove(): void {
    if (this.busy()) {
      return;
    }
    confirmAction(
      this.dialogs,
      this.transloco,
      'docs.codeLink.removeTitle',
      'docs.codeLink.removeConfirm',
      undefined,
      'docs.codeLink.remove',
      'primary-destructive',
    ).subscribe(() => {
      this.removing.set(true);
      this.finish(this.api.deleteCodeLink(this.data.projectId, this.data.pageId));
    });
  }

  protected busy(): boolean {
    return this.saving() || this.removing();
  }

  private finish(request: Observable<DocPageCodeLink | void>): void {
    request.subscribe({
      next: (link) => this.context.completeWith(link ?? null),
      error: (error: unknown) => {
        this.saving.set(false);
        this.removing.set(false);
        const { code } = apiError(error);
        this.serverError.set({
          field: FIELD_ERRORS[code] ?? 'paths',
          text: errorMessage(this.transloco, code),
        });
      },
    });
  }
}
