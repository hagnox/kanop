// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { startWith, switchMap } from 'rxjs';
import { TranslocoPipe } from '@jsverse/transloco';
import { TUI_DEFAULT_MATCHER, TuiBooleanHandler } from '@taiga-ui/cdk';
import {
  TuiDataList,
  TuiDropdown,
  TuiError,
  TuiFilterByInputPipe,
  type TuiFilterByInputOptions,
  TuiLabel,
  TuiLink,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiChevron, TuiInputChip, TuiMultiSelect } from '@taiga-ui/kit';
import { TagStore, UNKNOWN_TAG_COLOR } from '../../core/backlog/tag-store';
import { readableTextColor } from '../../core/color/note-color';
import { ProjectContext } from '../../core/project/project-context';
import { Tag, tagKey } from '../../model/tag';
import { TagOption } from '../tag-option/tag-option';

/** Backend limits (`Tags.MAX_COUNT`, `Tags.MAX_LENGTH`). */
export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 50;

export type TagsProblem = 'maxTags' | 'maxTagLength';

/** The first limit the tags break, or null. */
export function tagsProblem(tags: readonly string[] | null): TagsProblem | null {
  if ((tags?.length ?? 0) > MAX_TAGS) {
    return 'maxTags';
  }
  return tags?.some((tag) => tag.length > MAX_TAG_LENGTH) ? 'maxTagLength' : null;
}

export function tagsValidator(control: AbstractControl<string[] | null>): ValidationErrors | null {
  const problem = tagsProblem(control.value);
  return problem ? { [problem]: true } : null;
}

/**
 * Tags of an item, picked from the project's catalogue (its own and the global tags) with their
 * colour. Nothing can be typed in that is not in the catalogue; an archived tag the item already
 * carries stays and can be removed, but is not offered.
 */
@Component({
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TagOption,
    TranslocoPipe,
    TuiChevron,
    TuiDataList,
    TuiDropdown,
    TuiError,
    TuiFilterByInputPipe,
    TuiInputChip,
    TuiLabel,
    TuiLink,
    TuiMultiSelect,
    TuiTextfield,
  ],
  selector: 'kn-tag-field',
  templateUrl: './tag-field.html',
  styleUrl: './tag-field.scss',
})
export class TagField {
  private readonly store = inject(TagStore);
  private readonly context = inject(ProjectContext);

  /** About four options: with less room below the field, the list opens above it. */
  protected readonly dropdownMinHeight = 180;

  readonly control = input.required<FormControl<string[]>>();
  readonly projectId = input.required<number>();
  readonly readOnly = input(false);
  readonly testId = input.required<string>();
  /** Where the project's tags are created, for the members who may create them. */
  protected readonly catalogLink = computed(() => {
    const project = this.context.project();
    return project && this.context.canManageTags()
      ? ['/projects', project.pkey, 'settings', 'tags']
      : null;
  });

  private readonly catalog = computed(() => this.store.catalog(this.projectId())());
  private readonly optionList = viewChild('optionList', { read: ElementRef });
  /** Active tags, in catalogue order (global ones first, then by name). */
  protected readonly options = computed(() =>
    [...(this.catalog()?.values() ?? [])].filter((tag) => !tag.archived),
  );
  /**
   * The options are tags while the field holds names, so the field's stringify does not apply to
   * them: the typed text is matched against each tag's name.
   */
  protected readonly byName: TuiFilterByInputOptions<Tag>['filter'] = (tags, search) =>
    tags.filter((tag) => TUI_DEFAULT_MATCHER(tag, search, (option) => option.name));

  private readonly tags = toSignal(
    toObservable(this.control).pipe(
      switchMap((control) => control.valueChanges.pipe(startWith(control.value))),
    ),
    { initialValue: [] as string[] },
  );
  protected readonly problem = computed(() => tagsProblem(this.tags()));
  protected readonly limits = { count: MAX_TAGS, length: MAX_TAG_LENGTH };
  /** The search Enter could not settle because it matches several tags; shown until it changes. */
  protected readonly ambiguous = signal<string | null>(null);

  /** A typed name outside the catalogue, or an archived one the item did not carry, cannot be added. */
  protected readonly refused: TuiBooleanHandler<string> = (name) => {
    const tag = this.catalog()?.get(tagKey(name));
    if (!tag) {
      return true;
    }
    return tag.archived && !this.control().value.some((kept) => tagKey(kept) === tagKey(name));
  };

  constructor() {
    // A name typed in another case is the catalogue's tag: show and save its spelling.
    effect(() => {
      const tags = this.tags();
      // Read after the early return: an empty field must not load the catalogue on its own.
      if (!tags?.length) {
        return;
      }
      const catalog = this.catalog();
      if (!catalog) {
        return;
      }
      const spelled = tags.map((name) => catalog.get(tagKey(name))?.name ?? name);
      if (spelled.some((name, index) => name !== tags[index])) {
        untracked(() => this.control().setValue(spelled));
      }
    });
    // The limits belong to the field, so every form that embeds it blocks an oversized list.
    effect(() => {
      const control = this.control();
      untracked(() => {
        control.addValidators(tagsValidator);
        control.updateValueAndValidity({ emitEvent: false });
      });
    });
  }

  protected color(name: string): string {
    return this.catalog()?.get(tagKey(name))?.color ?? UNKNOWN_TAG_COLOR;
  }

  protected textColor(name: string): string {
    return readableTextColor(this.color(name));
  }

  protected reload(): void {
    this.store.revalidate(this.projectId());
  }

  /**
   * The arrow keys move the focus from the input into the option list: the search stays then, so
   * the list keeps its filter, and is cleared once the list closes.
   */
  protected leave(search: HTMLInputElement, event: FocusEvent): void {
    const next = event.relatedTarget;
    if (next instanceof Node && this.optionList()?.nativeElement.contains(next)) {
      return;
    }
    this.clearSearch(search);
  }

  /**
   * Enter adds a typed name only when it is a whole tag name; a search that leaves a single tag
   * picks that tag too.
   */
  protected pickOnlyMatch(search: HTMLInputElement): void {
    const text = search.value.trim();
    const matches = this.byName(this.options(), text);
    const exact = matches.some((tag) => tagKey(tag.name) === tagKey(text));
    this.ambiguous.set(text && matches.length > 1 && !exact ? text : null);
    if (!text || matches.length !== 1 || tagKey(matches[0].name) === tagKey(text)) {
      return;
    }
    const tags = this.control().value;
    if (!tags.some((name) => tagKey(name) === tagKey(matches[0].name))) {
      this.control().setValue([...tags, matches[0].name]);
    }
    this.clearSearch(search);
  }

  /** Text matching no tag would otherwise stay typed in the field once the list closes. */
  protected clearSearch(search: HTMLInputElement): void {
    this.ambiguous.set(null);
    if (search.value) {
      search.value = '';
      search.dispatchEvent(new Event('input'));
    }
  }

  protected isArchived(name: string): boolean {
    return this.catalog()?.get(tagKey(name))?.archived ?? false;
  }
}
