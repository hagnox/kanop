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
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TuiButton,
  TuiCheckbox,
  TuiDialogService,
  TuiDropdown,
  TuiError,
  TuiIcon,
  TuiInput,
  TuiLabel,
  TuiLink,
  TuiNotification,
  TuiNotificationService,
  TuiTextfield,
  TuiTitle,
} from '@taiga-ui/core';
import {
  TuiBadge,
  TuiButtonLoading,
  TuiChevron,
  TuiDataListWrapper,
  TuiInputNumber,
  TuiPassword,
  TuiSelect,
  TuiSkeleton,
  TuiSwitch,
} from '@taiga-ui/kit';
import { TuiBlockStatus, TuiCardLarge, TuiForm, TuiHeader } from '@taiga-ui/layout';
import { forkJoin, startWith } from 'rxjs';
import { AssistantAdminApi } from '../../../core/admin/assistant-admin-api';
import { apiError, errorMessage } from '../../../core/api-error';
import { confirmAction } from '../../../core/confirm';
import { validationMessage } from '../../../core/form-error';
import { formatDateTime } from '../../../core/i18n/date-time';
import { ProjectApi } from '../../../core/project/project-api';
import { HasUnsavedChanges } from '../../../core/routing/unsaved-changes-guard';
import { settingsCrumbs, settingsLabel } from '../../../core/settings/settings-sections';
import {
  ASSISTANT_BASE_URL_EXAMPLE,
  ASSISTANT_KEY_REQUIRED,
  ASSISTANT_LIMITS,
  ASSISTANT_PROVIDERS,
  ASSISTANT_USAGE_PERIODS,
  ASSISTANT_USAGE_UNITS,
  AssistantProvider,
  AssistantSettings,
  AssistantSettingsRequest,
  AssistantUsagePeriod,
  AssistantUsageUnit,
  assistantHost,
  assistantOrigin,
} from '../../../model/assistant';
import { ProjectSummary } from '../../../model/project';
import { PageHeader } from '../../../shared/page-header/page-header';
import { ProjectPicker } from '../../../shared/project-picker/project-picker';
import { AssistantConnectionTest } from '../assistant-connection-test/assistant-connection-test';
import { AssistantUsageMeter } from '../assistant-usage-meter/assistant-usage-meter';

type Status = { key: string; appearance: 'info' | 'positive' | 'neutral' };

/** Field errors in page order, with the control to focus when Save finds one. */
const FIELD_INPUTS = [
  ['provider', 'kn-admin-assistant-provider-select'],
  ['baseUrl', 'kn-admin-assistant-base-url-input'],
  ['model', 'kn-admin-assistant-model-input'],
  ['apiKey', 'kn-admin-assistant-key-input'],
  ['usageCap', 'kn-admin-assistant-cap-input'],
  ['consent', 'kn-admin-assistant-consent-checkbox'],
] as const;

const HTTP_URL = /^https?:\/\/[^\s/?#]+[^\s?#]*$/i;

/**
 * Settings > Instance > Assistant: the model provider the assistant panel uses, the write-only key,
 * the consent to send project content to the provider, the projects it may read and the usage cap.
 */
@Component({
  imports: [
    AssistantConnectionTest,
    AssistantUsageMeter,
    PageHeader,
    ProjectPicker,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiButtonLoading,
    TuiCardLarge,
    TuiCheckbox,
    TuiChevron,
    TuiDataListWrapper,
    TuiDropdown,
    TuiError,
    TuiForm,
    TuiHeader,
    TuiIcon,
    TuiInput,
    TuiInputNumber,
    TuiLabel,
    TuiLink,
    TuiNotification,
    TuiPassword,
    TuiSelect,
    TuiSkeleton,
    TuiSwitch,
    TuiTextfield,
    TuiTitle,
  ],
  selector: 'kn-admin-assistant',
  styleUrls: ['../admin-page.scss', './admin-assistant.scss'],
  templateUrl: './admin-assistant.html',
})
export class AdminAssistant implements HasUnsavedChanges {
  private readonly api = inject(AssistantAdminApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly projectApi = inject(ProjectApi);
  private readonly transloco = inject(TranslocoService);
  private readonly dialogs = inject(TuiDialogService);
  private readonly notifications = inject(TuiNotificationService);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  protected readonly crumbs = settingsCrumbs('assistant');
  protected readonly heading = settingsLabel('assistant');
  protected readonly providers = ASSISTANT_PROVIDERS;
  protected readonly units = ASSISTANT_USAGE_UNITS;
  protected readonly periods = ASSISTANT_USAGE_PERIODS;
  protected readonly limits = ASSISTANT_LIMITS;
  protected readonly placeholders = [1, 2, 3, 4, 5];

  protected readonly settings = signal<AssistantSettings | null>(null);
  protected readonly projects = signal<ProjectSummary[]>([]);
  protected readonly loading = signal(true);
  protected readonly failureCode = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly deletingKey = signal(false);
  protected readonly submitted = signal(false);
  protected readonly serverError = signal<string | null>(null);
  /** The admin chose to replace the stored key: the key field shows instead of "Key saved". */
  protected readonly replacingKey = signal(false);

  protected readonly form = new FormGroup({
    provider: new FormControl<AssistantProvider | null>(null, Validators.required),
    baseUrl: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(ASSISTANT_LIMITS.baseUrl),
        Validators.pattern(HTTP_URL),
      ],
    }),
    model: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(ASSISTANT_LIMITS.model)],
    }),
    apiKey: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(ASSISTANT_LIMITS.apiKey)],
    }),
    allowedProjectIds: new FormControl<number[]>([], { nonNullable: true }),
    usageCap: new FormControl<number | null>(null, Validators.min(1)),
    usageUnit: new FormControl<AssistantUsageUnit>('REQUESTS', { nonNullable: true }),
    usagePeriod: new FormControl<AssistantUsagePeriod>('MONTH', { nonNullable: true }),
    consent: new FormControl(false, { nonNullable: true }),
    enabled: new FormControl(false, { nonNullable: true }),
  });

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null)));

  /** The form as last loaded or saved, to tell whether it has changes. */
  private readonly pristine = signal('');
  protected readonly dirty = computed(() => {
    this.values();
    return this.snapshot() !== this.pristine() || this.replacingKey();
  });

  protected readonly status = computed<Status | null>(() => {
    const settings = this.settings();
    if (!settings) {
      return null;
    }
    if (!settings.provider) {
      return { key: 'admin.assistant.status.notConfigured', appearance: 'info' };
    }
    return settings.enabled
      ? { key: 'admin.assistant.status.enabled', appearance: 'positive' }
      : { key: 'admin.assistant.status.disabled', appearance: 'neutral' };
  });

  protected readonly provider = computed(() => {
    this.values();
    return this.form.controls.provider.value;
  });

  protected readonly baseUrlExample = computed(() => {
    const provider = this.provider();
    return provider
      ? ASSISTANT_BASE_URL_EXAMPLE[provider]
      : ASSISTANT_BASE_URL_EXAMPLE.OPENAI_COMPATIBLE;
  });

  /** Origin the content would be sent to, from the URL being typed. */
  protected readonly origin = computed(() => {
    this.values();
    return assistantOrigin(this.form.controls.baseUrl.value);
  });

  /** The saved consent still covers the origin in the form. */
  protected readonly consentKept = computed(() => {
    const consent = this.settings()?.consent;
    return !!consent && consent.origin === this.origin();
  });

  protected readonly consentParams = computed(() => {
    const consent = this.settings()?.consent;
    return {
      origin: this.origin() ?? '',
      by: consent?.givenBy ?? '',
      at: consent ? formatDateTime(consent.givenAt, this.lang()) : '',
    };
  });

  protected readonly keyStored = computed(() => this.settings()?.apiKeyStored === true);
  protected readonly keyRequired = computed(() => {
    const provider = this.provider();
    return !!provider && ASSISTANT_KEY_REQUIRED.has(provider);
  });

  /** A new provider or host deletes the stored key on save unless a new one is typed. */
  protected readonly keyWillBeDeleted = computed(() => {
    this.values();
    const settings = this.settings();
    if (!settings?.apiKeyStored || !settings.provider || this.replacingKey()) {
      return false;
    }
    return (
      this.form.controls.provider.value !== settings.provider ||
      assistantHost(this.form.controls.baseUrl.value) !== assistantHost(settings.baseUrl)
    );
  });

  /** The saved count belongs to the saved unit and period; another one starts from zero on save. */
  protected readonly countRestarts = computed(() => {
    this.values();
    const settings = this.settings();
    const controls = this.form.controls;
    return (
      !!settings &&
      (controls.usageUnit.value !== settings.usageUnit ||
        controls.usagePeriod.value !== settings.usagePeriod)
    );
  });

  protected readonly keyFieldShown = computed(
    () => !this.keyStored() || this.replacingKey() || this.keyWillBeDeleted(),
  );

  protected readonly errors = computed(() => {
    this.values();
    if (!this.submitted()) {
      return {
        provider: null,
        baseUrl: null,
        model: null,
        apiKey: null,
        usageCap: null,
        consent: null,
      };
    }
    const controls = this.form.controls;
    const required = this.transloco.translate('validation.required');
    const keyMissing =
      this.keyRequired() && controls.apiKey.value.trim() === '' && this.keyFieldShown();
    return {
      provider: controls.provider.value ? null : required,
      baseUrl:
        controls.baseUrl.value.trim() === ''
          ? required
          : validationMessage(
              this.transloco,
              controls.baseUrl.errors,
              'admin.assistant.errors.baseUrl',
            ),
      model:
        controls.model.value.trim() === ''
          ? required
          : validationMessage(this.transloco, controls.model.errors),
      apiKey: keyMissing
        ? this.transloco.translate('admin.assistant.errors.keyRequired')
        : validationMessage(this.transloco, controls.apiKey.errors),
      usageCap: controls.usageCap.errors?.['min']
        ? this.transloco.translate('admin.assistant.errors.cap')
        : null,
      consent:
        controls.enabled.value && !this.consentKept() && !controls.consent.value
          ? this.transloco.translate('admin.assistant.errors.consent')
          : null,
    };
  });

  /** Emits once the active language's file is loaded, so the select labels are never raw keys. */
  private readonly translations = toSignal(this.transloco.selectTranslation());

  protected readonly providerLabel = computed(() => {
    this.translations();
    return (provider: AssistantProvider): string =>
      this.transloco.translate(`admin.assistant.providers.${provider}`);
  });
  protected readonly unitLabel = computed(() => {
    this.translations();
    return (unit: AssistantUsageUnit): string =>
      this.transloco.translate(`admin.assistant.usage.unitNames.${unit}`);
  });
  protected readonly periodLabel = computed(() => {
    this.translations();
    return (period: AssistantUsagePeriod): string =>
      this.transloco.translate(`admin.assistant.usage.periods.${period}`);
  });
  /** Chip text of an allowed project the admin cannot see: it keeps its id. */
  protected readonly unknownProject = computed(() => {
    this.translations();
    return (id: number): string =>
      this.transloco.translate('admin.assistant.projects.unknown', { id });
  });

  constructor() {
    this.load();
    this.form.controls.provider.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((provider) => this.prefillBaseUrl(provider));
    // A key typed for a new provider or host is not sent once its field hides again, so drop it.
    effect(() => {
      if (!this.keyFieldShown() && this.form.controls.apiKey.value !== '') {
        this.form.controls.apiKey.setValue('');
      }
    });
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  protected load(): void {
    this.loading.set(true);
    this.failureCode.set(null);
    forkJoin({
      settings: this.api.get(),
      projects: this.projectApi.readable(this.lang()),
    }).subscribe({
      next: ({ settings, projects }) => {
        this.projects.set(projects);
        this.show(settings);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.failureCode.set(apiError(error).code);
        this.loading.set(false);
      },
    });
  }

  protected replaceKey(): void {
    this.replacingKey.set(true);
    this.focusLater('kn-admin-assistant-key-input');
  }

  protected keepKey(): void {
    this.replacingKey.set(false);
    this.form.controls.apiKey.setValue('');
    this.focusLater('kn-admin-assistant-key-replace-button');
  }

  protected deleteKey(): void {
    confirmAction(
      this.dialogs,
      this.transloco,
      'admin.assistant.key.deleteTitle',
      'admin.assistant.key.deleteConfirm',
      undefined,
      'admin.assistant.key.delete',
      'primary-destructive',
    ).subscribe(() => {
      this.deletingKey.set(true);
      this.api.deleteApiKey().subscribe({
        next: (settings) => {
          this.deletingKey.set(false);
          if (this.dirty()) {
            this.settings.set(settings);
          } else {
            this.show(settings);
          }
          this.notify(this.transloco.translate('admin.assistant.key.deleted'), 'positive');
        },
        error: (error: unknown) => {
          this.deletingKey.set(false);
          this.notify(errorMessage(this.transloco, apiError(error).code), 'negative');
        },
      });
    });
  }

  protected save(): void {
    this.submitted.set(true);
    this.serverError.set(null);
    const errors = this.errors();
    if (this.saving()) {
      return;
    }
    const invalid = FIELD_INPUTS.find(([field]) => errors[field]);
    if (invalid || this.form.invalid) {
      this.focusLater(invalid?.[1] ?? 'kn-admin-assistant-save-button');
      return;
    }
    this.saving.set(true);
    this.api.update(this.request()).subscribe({
      next: (settings) => {
        this.saving.set(false);
        this.show(settings);
        this.notify(this.transloco.translate('admin.assistant.saved'), 'positive');
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.serverError.set(errorMessage(this.transloco, apiError(error).code));
      },
    });
  }

  /** A new provider gets its usual address when the field is empty or still holds another provider's. */
  private prefillBaseUrl(provider: AssistantProvider | null): void {
    const control = this.form.controls.baseUrl;
    const examples = Object.values(ASSISTANT_BASE_URL_EXAMPLE);
    if (provider && (control.value.trim() === '' || examples.includes(control.value.trim()))) {
      control.setValue(ASSISTANT_BASE_URL_EXAMPLE[provider]);
    }
  }

  private focusLater(testId: string): void {
    afterNextRender(
      () => {
        const target = this.host.nativeElement.querySelector<HTMLElement>(
          `[data-testid="${testId}"]`,
        );
        target?.scrollIntoView?.({ block: 'center' });
        target?.focus();
      },
      { injector: this.injector },
    );
  }

  private show(settings: AssistantSettings): void {
    this.settings.set(settings);
    this.replacingKey.set(false);
    this.submitted.set(false);
    this.serverError.set(null);
    this.form.reset({
      provider: settings.provider,
      baseUrl: settings.baseUrl ?? '',
      model: settings.model ?? '',
      apiKey: '',
      allowedProjectIds: settings.allowedProjectIds,
      usageCap: settings.usageCap,
      usageUnit: settings.usageUnit,
      usagePeriod: settings.usagePeriod,
      consent: false,
      enabled: settings.enabled,
    });
    this.pristine.set(this.snapshot());
  }

  private request(): AssistantSettingsRequest {
    const value = this.form.getRawValue();
    const apiKey = value.apiKey.trim();
    return {
      provider: value.provider!,
      baseUrl: value.baseUrl.trim(),
      model: value.model.trim(),
      apiKey: this.keyFieldShown() ? apiKey || null : null,
      enabled: value.enabled,
      consent: !this.consentKept() && value.consent,
      allowedProjectIds: value.allowedProjectIds,
      usageCap: value.usageCap,
      usageUnit: value.usageUnit,
      usagePeriod: value.usagePeriod,
    };
  }

  private snapshot(): string {
    return JSON.stringify(this.form.getRawValue());
  }

  private notify(text: string, appearance: 'positive' | 'negative'): void {
    this.notifications.open(text, { appearance }).subscribe();
  }
}
