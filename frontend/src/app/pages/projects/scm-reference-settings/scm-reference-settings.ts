// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiError,
  TuiInput,
  TuiLabel,
  TuiNotificationService,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiButtonLoading, TuiInputChip, TuiSkeleton, TuiSwitch } from '@taiga-ui/kit';
import { TuiForm } from '@taiga-ui/layout';
import { startWith } from 'rxjs';
import { errorMessage } from '../../../core/api-error';
import { validationMessage } from '../../../core/form-error';
import { BranchTemplateProblem, branchName, branchTemplateErrors } from '../../../core/scm/branch';
import { referenceExample } from '../../../core/scm/reference';
import { ScmApi } from '../../../core/scm/scm-api';
import { ScmFormErrors } from '../../../core/scm/scm-form-errors';
import {
  keywordsErrors,
  patternErrors,
  prefixErrors,
  releaseTagExample,
  releaseTagPatternErrors,
  settingsFormValue,
  settingsRequest,
} from '../../../core/scm/settings-request';
import { SCM_LIMITS } from '../../../model/scm';

type Field = 'prefix' | 'storyPattern' | 'taskPattern' | 'closingKeywords' | 'releaseTagPattern';

const REFERENCE_FIELDS = ['prefix', 'storyPattern', 'taskPattern', 'closingKeywords'] as const;
const BRANCH_FIELDS = ['branchTemplate', 'commentOnReviews'] as const;
const TAG_FIELDS = ['releaseTagPattern'] as const;

/** Example release version shown in the release tag preview. */
const EXAMPLE_VERSION = '1.2.0';

/** Example item number shown in the live preview. */
const EXAMPLE_UID = 42;

/**
 * How commits, branches and reviews refer to a story or a task: prefix, the two patterns (with a
 * live example such as KAN-42) and the closing keywords; then the name of the branches Kanop
 * creates and whether it comments on reviews; then the name of release tags. Product Owners and
 * Scrum Masters edit.
 */
@Component({
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    TuiButton,
    TuiButtonLoading,
    TuiError,
    TuiForm,
    TuiInput,
    TuiInputChip,
    TuiLabel,
    TuiSkeleton,
    TuiSwitch,
    TuiTextfield,
  ],
  selector: 'kn-scm-reference-settings',
  styleUrl: './scm-reference-settings.scss',
  templateUrl: './scm-reference-settings.html',
})
export class ScmReferenceSettings {
  private readonly api = inject(ScmApi);
  private readonly notifications = inject(TuiNotificationService);
  private readonly transloco = inject(TranslocoService);

  readonly projectId = input.required<number>();
  readonly pkey = input.required<string>();
  readonly editable = input(false);
  readonly sectionError = output<string>();

  protected readonly limits = SCM_LIMITS;
  protected readonly separator = /[\s,;]/;
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly serverErrors = new ScmFormErrors(this.transloco);
  protected readonly form = new FormGroup({
    prefix: new FormControl('', {
      nonNullable: true,
      validators: [(control) => prefixErrors(control.value)],
    }),
    storyPattern: new FormControl('', {
      nonNullable: true,
      validators: [(control) => patternErrors(control.value)],
    }),
    taskPattern: new FormControl('', {
      nonNullable: true,
      validators: [(control) => patternErrors(control.value)],
    }),
    closingKeywords: new FormControl<string[]>([], {
      nonNullable: true,
      validators: [(control) => keywordsErrors(control.value)],
    }),
    branchTemplate: new FormControl('', {
      nonNullable: true,
      validators: [(control) => branchTemplateErrors(control.value)],
    }),
    commentOnReviews: new FormControl(false, { nonNullable: true }),
    releaseTagPattern: new FormControl('', {
      nonNullable: true,
      validators: [(control) => releaseTagPatternErrors(control.value)],
    }),
  });

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));
  private readonly translation = toSignal(this.transloco.selectTranslation());

  /** The prefix the server will use: the typed one, else the project key. */
  protected readonly effectivePrefix = computed(() => {
    this.values();
    return this.form.controls.prefix.value.trim() || this.pkey();
  });
  protected readonly storyExample = computed(() => this.example('storyPattern'));
  protected readonly taskExample = computed(() => this.example('taskPattern'));
  protected readonly prefixError = computed(() => this.fieldError('prefix'));
  protected readonly storyPatternError = computed(() => this.fieldError('storyPattern'));
  protected readonly taskPatternError = computed(() => this.fieldError('taskPattern'));
  protected readonly keywordsError = computed(() => this.fieldError('closingKeywords'));
  /** Checked while typing, like the branch template. */
  protected readonly releaseTagError = computed(() => {
    this.values();
    this.translation();
    const control = this.form.controls.releaseTagPattern;
    return this.submitted() || control.dirty ? this.message(control.errors) : null;
  });
  /** The tag of an example release, empty while the pattern is invalid. */
  protected readonly releaseTagExample = computed(() => {
    this.values();
    const control = this.form.controls.releaseTagPattern;
    return control.invalid ? '' : releaseTagExample(control.value, EXAMPLE_VERSION);
  });
  protected readonly exampleVersion = EXAMPLE_VERSION;
  /** Checked while typing (not only on save), naming the rule the template breaks. */
  protected readonly branchTemplateError = computed(() => {
    this.values();
    this.translation();
    if (this.serverErrors.code('branchTemplate') === 'INVALID_BRANCH_TEMPLATE') {
      return this.transloco.translate('scm.branches.serverInvalid');
    }
    const control = this.form.controls.branchTemplate;
    return (
      this.serverErrors.message('branchTemplate') ??
      (this.submitted() || control.dirty ? this.message(control.errors) : null)
    );
  });
  /** The branch of an example story, empty while the template or the story pattern is invalid. */
  protected readonly branchExample = computed(() => {
    this.values();
    this.translation();
    const template = this.form.controls.branchTemplate;
    if (
      template.invalid ||
      this.form.controls.storyPattern.invalid ||
      this.serverErrors.code('branchTemplate') !== null
    ) {
      return '';
    }
    return branchName(
      template.value.trim(),
      this.storyExample(),
      EXAMPLE_UID,
      this.transloco.translate('scm.branches.exampleStory'),
    );
  });
  protected readonly serverPatternError = computed(() => {
    this.values();
    return this.serverErrors.message('pattern');
  });

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      untracked(() => this.load(projectId));
    });
    effect(() => {
      if (this.editable()) {
        this.form.enable({ emitEvent: false });
      } else {
        this.form.disable({ emitEvent: false });
      }
    });
    this.form.valueChanges.subscribe(() => this.serverErrors.clear('pattern'));
    this.form.controls.branchTemplate.valueChanges.subscribe(() =>
      this.serverErrors.clear('branchTemplate'),
    );
  }

  protected load(projectId = this.projectId()): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.settings(projectId).subscribe({
      next: (settings) => {
        this.form.reset(settingsFormValue(settings));
        this.submitted.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected save(): void {
    this.submitted.set(true);
    if (!this.editable() || this.saving() || this.form.invalid) {
      return;
    }
    this.saving.set(true);
    const savedKey = this.savedKey();
    this.api.updateSettings(this.projectId(), settingsRequest(this.form.getRawValue())).subscribe({
      next: (settings) => {
        this.saving.set(false);
        this.form.reset(settingsFormValue(settings));
        this.submitted.set(false);
        this.notifications
          .open(this.transloco.translate(savedKey), { appearance: 'positive' })
          .subscribe();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        const { code, target } = this.serverErrors.record(error);
        if (target === 'section') {
          this.sectionError.emit(code);
        } else if (target === null) {
          this.notifications
            .open(errorMessage(this.transloco, code), { appearance: 'negative' })
            .subscribe();
        }
      },
    });
  }

  /** The toast names the part of the section that changed, else the whole section. */
  private savedKey(): string {
    const controls = this.form.controls;
    const parts = [
      { key: 'scm.reference.saved', dirty: REFERENCE_FIELDS.some((name) => controls[name].dirty) },
      { key: 'scm.branches.saved', dirty: BRANCH_FIELDS.some((name) => controls[name].dirty) },
      { key: 'scm.releaseTags.saved', dirty: TAG_FIELDS.some((name) => controls[name].dirty) },
    ].filter((part) => part.dirty);
    return parts.length === 1 ? parts[0].key : 'scm.reference.settingsSaved';
  }

  private example(name: 'storyPattern' | 'taskPattern'): string {
    this.values();
    const pattern = this.form.controls[name].value.trim();
    return pattern === '' ? '' : referenceExample(pattern, this.effectivePrefix(), EXAMPLE_UID);
  }

  private message(errors: ValidationErrors | null): string | null {
    if (errors?.['scmPattern']) {
      return this.transloco.translate('validation.scmPattern');
    }
    if (errors?.['scmKeyword']) {
      return this.transloco.translate('validation.scmKeyword');
    }
    if (errors?.['scmReleaseTag']) {
      return this.transloco.translate('validation.scmReleaseTag');
    }
    const branch = errors?.['scmBranchTemplate'] as BranchTemplateProblem | undefined;
    if (branch) {
      return this.transloco.translate(`validation.scmBranchTemplate.${branch.rule}`, {
        max: SCM_LIMITS.branchTemplate,
        placeholder: branch.rule === 'duplicate' ? branch.placeholder : '',
      });
    }
    return validationMessage(this.transloco, errors);
  }

  private fieldError(name: Field): string | null {
    this.values();
    return this.submitted() ? this.message(this.form.controls[name].errors) : null;
  }
}
