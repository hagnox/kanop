// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { tuiGenerateId } from '@taiga-ui/cdk';
import { TuiHint } from '@taiga-ui/core';
import { TagStore, UNKNOWN_TAG_COLOR } from '../../core/backlog/tag-store';
import { noteTags, readableTextColor } from '../../core/color/note-color';
import { ProjectContext } from '../../core/project/project-context';
import { tagKey } from '../../model/tag';

/**
 * Legacy tag labels on a sticky note: up to three colored labels (`max`), then "+n". One small row of its
 * own under the feature chip: tags never grow into the centre of the note, which opens the item.
 * The row keeps, in order, every tag that fits whole (a short tag after a long one that does not
 * fit still gets its place), and "+n" follows the last one, counting the others with their names
 * in its hint. Only when no tag fits whole does the first one shrink with an ellipsis (full name
 * in a hint), down to a few readable letters; below that only "+n" is shown.
 * The hidden names show in the hint of "+n" on hover, and on keyboard focus of the card's button
 * when the note sits in one (a focusable "+n" cannot be nested in a button), else of "+n" itself.
 * The tag list describes that button for screen readers (`aria-describedby`); it is aria-hidden so
 * it never joins the button's name when the button has no aria-label of its own.
 */
@Component({
  imports: [TranslocoPipe, TuiHint],
  selector: 'kn-note-tags',
  host: { '[style.--kn-note-tags-natural]': 'natural()' },
  template: `
    <span #list class="list" [class.collapsed]="collapsed()">
      @for (tag of view().shown; track tag; let index = $index) {
        <span
          class="tag"
          tuiHintOverflow
          [class.dropped]="dropped().has(index)"
          data-testid="kn-note-tag"
          [attr.data-tag]="tag"
          [class.archived]="isArchived(tag)"
          [style.background]="color(tag)"
          [style.color]="text(tag)"
          >{{ tag }}</span
        >
      }
    </span>
    @if (hidden().length > 0) {
      <span
        #more
        class="more"
        data-testid="kn-note-tags-more"
        [tuiHint]="hidden().join(', ')"
        [tuiHintDescribe]="ownerId()"
        [attr.tabindex]="ownerId() ? null : 0"
        [attr.role]="ownerId() ? null : 'img'"
        [attr.aria-label]="
          ownerId() ? null : ('tags.moreLabel' | transloco: { tags: hidden().join(', ') })
        "
        >{{ 'tags.more' | transloco: { count: hidden().length } }}</span
      >
    }
    @if (ownerId()) {
      <span class="kn-visually-hidden" aria-hidden="true" [id]="descriptionId">{{
        'tags.listLabel' | transloco: { tags: tags().join(', ') }
      }}</span>
    }
  `,
  styles: `
    :host,
    .list {
      display: flex;
      gap: 0.25rem;
      min-inline-size: 0;
      max-block-size: 1rem;
      overflow: hidden;
    }

    .list.collapsed {
      display: none;
    }

    :host {
      flex: none;
    }

    .list {
      flex: 0 1 auto;
    }

    .tag,
    .more {
      overflow: hidden;
      padding: 0 0.25rem;
      font-size: 0.75rem;
      line-height: 1rem;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .tag {
      flex: 0 1 auto;
      min-inline-size: 0;
      // A long tag would take the whole row and leave no room for the next ones.
      max-inline-size: 8rem;
      border-radius: 0.125rem;
      // A tag of the note's own colour would melt into it: a faint frame of its text colour.
      box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 30%, transparent);
    }

    .tag.dropped {
      display: none;
    }

    .more {
      flex: none;
      border-radius: 0.125rem;
    }

    .more:focus-visible {
      outline: 2px solid var(--tui-border-focus);
    }

    .archived {
      text-decoration: line-through;
    }
  `,
})
export class NoteTags {
  readonly tags = input.required<readonly string[]>();
  /** Whose catalogue colours the tags; the open project by default (search lists several). */
  readonly projectId = input<number | null>(null);
  /** At most this many tags before "+n" (null: as many as the room takes, as in a board lane header). */
  readonly max = input<number | null>(3);

  private readonly store = inject(TagStore);
  private readonly context = inject(ProjectContext);
  private readonly catalog = computed(() => {
    // An item without tags has nothing to colour: no catalogue read for it.
    if (this.tags().length === 0) {
      return null;
    }
    const projectId = this.projectId() ?? this.context.project()?.id;
    return projectId === undefined ? null : this.store.catalog(projectId)();
  });

  protected readonly view = computed(() => noteTags(this.tags(), this.max()));
  // Both start over when the tags change: every tag is laid out, and so measured, once.
  /** Indexes of the shown tags left out for want of room. */
  protected readonly dropped = linkedSignal<unknown, ReadonlySet<number>>({
    source: this.view,
    computation: () => new Set(),
  });
  /** No room for the first tag at its minimum width: the count stands for every tag. */
  protected readonly collapsed = linkedSignal<unknown, boolean>({
    source: this.view,
    computation: () => false,
  });
  /**
   * Width of the whole row with every tag shown, for a host sized by its content (board lane
   * header): with tags dropped its content shrinks, and it would never ask for the room back.
   */
  protected readonly natural = signal<string | null>(null);
  protected readonly hidden = computed(() => {
    const { shown } = this.view();
    if (this.collapsed()) {
      return [...this.tags()];
    }
    const dropped = this.dropped();
    return [...shown.filter((_, index) => dropped.has(index)), ...this.tags().slice(shown.length)];
  });
  /** Natural width of each tag, measured while it was laid out: a dropped tag has no box. */
  private readonly widths = new Map<string, number>();
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly more = viewChild<ElementRef<HTMLElement>>('more');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** Id of the button or link the note sits in, whose keyboard focus shows the hint of "+n"; '' for none. */
  protected readonly ownerId = signal('');
  protected readonly descriptionId = tuiGenerateId();

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      // Not any focusable ancestor: a task card's tags sit outside its button, under the board's
      // focusable scroller, which would then show every hint of the board at once.
      const owner = this.host.parentElement?.closest<HTMLElement>('button, a[href]');
      if (owner) {
        owner.id ||= tuiGenerateId();
        this.ownerId.set(owner.id);
        const described = owner.getAttribute('aria-describedby');
        owner.setAttribute(
          'aria-describedby',
          described ? `${described} ${this.descriptionId}` : this.descriptionId,
        );
        destroyRef.onDestroy(() => {
          const rest = (owner.getAttribute('aria-describedby') ?? '')
            .split(' ')
            .filter((id) => id && id !== this.descriptionId);
          if (rest.length > 0) {
            owner.setAttribute('aria-describedby', rest.join(' '));
          } else {
            owner.removeAttribute('aria-describedby');
          }
        });
      }
    });
    const measure = () => this.fit([...this.list().nativeElement.children] as HTMLElement[]);
    afterRenderEffect(() => {
      this.view();
      measure();
    });
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      afterNextRender(() => {
        observer.observe(this.list().nativeElement);
        // A collapsed list has no box: the host's width tells when the room comes back.
        observer.observe(this.host);
      });
      destroyRef.onDestroy(() => observer.disconnect());
    }
  }

  // The host width must not follow its content, or a row would never get the room back: it is
  // stretched in a card's chip column and `flex: 1 1 0` in a list row (`card-chips` and
  // `card-chips-inline` in shared/_card.scss); in a board lane header its flex basis is the
  // natural width of the row (`--kn-note-tags-natural`, board-story-lane.scss) and it keeps a
  // minimum width for one tag and "+n", so it never collapses there.
  private fit(labels: HTMLElement[]): void {
    const room = this.host.clientWidth;
    // Not laid out (hidden, or no layout engine): nothing to measure.
    if (labels.length === 0 || room === 0) {
      return;
    }
    const { shown } = this.view();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const widest = this.pixels(getComputedStyle(labels[0]).maxInlineSize, rem) || Infinity;
    const natural = labels.map((label, index) => {
      if (label.offsetParent !== null) {
        // scrollWidth is rounded to the nearest pixel, and so is the room: a tag of 53.3 px read
        // as 53 px got a 53 px box and its ellipsis, however much room was left.
        this.widths.set(shown[index], label.scrollWidth + 1);
      }
      return this.widths.get(shown[index]) ?? widest;
    });
    const widths = natural.map((width) => Math.min(width, widest));
    // A tag longer than its cap is cut wherever it goes: it never counts as whole.
    const whole = natural.map((width) => (width > widest ? Infinity : width));
    const gap = this.pixels(getComputedStyle(this.host).columnGap, rem);
    const more = this.more()?.nativeElement;
    // "+n" is not there yet the first time a tag is left out: about two characters wide.
    const reserve = (more?.offsetWidth || 1.75 * rem) + gap;
    const all = widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1);
    this.natural.set(`${Math.ceil(all + (this.tags().length > shown.length ? reserve : 0))}px`);
    let kept = this.wholeTags(whole, room, gap);
    if (kept.length < this.tags().length) {
      kept = this.wholeTags(whole, room - reserve, gap);
    }
    const left = room - (this.tags().length > 1 ? reserve : 0);
    const collapsed = kept.length === 0 && left < Math.min(3.5 * rem, widths[0]);
    if (kept.length === 0 && !collapsed) {
      kept = [0];
    }
    this.collapsed.set(collapsed);
    const dropped = new Set(
      shown.map((_, index) => index).filter((index) => !kept.includes(index)),
    );
    const current = this.dropped();
    if (dropped.size !== current.size || [...dropped].some((index) => !current.has(index))) {
      this.dropped.set(dropped);
    }
  }

  /** The tags that fit whole in the room, in order, skipping the ones that do not. */
  private wholeTags(widths: number[], room: number, gap: number): number[] {
    const kept: number[] = [];
    let used = 0;
    widths.forEach((width, index) => {
      const needed = (kept.length > 0 ? gap : 0) + width;
      if (used + needed <= room) {
        kept.push(index);
        used += needed;
      }
    });
    return kept;
  }

  /** A computed length in pixels (a stylesheet value may still be in rem). */
  private pixels(length: string, rem: number): number {
    const value = parseFloat(length) || 0;
    return length.endsWith('rem') ? value * rem : value;
  }

  protected color(tag: string): string {
    return this.catalog()?.get(tagKey(tag))?.color ?? UNKNOWN_TAG_COLOR;
  }

  protected isArchived(tag: string): boolean {
    return this.catalog()?.get(tagKey(tag))?.archived ?? false;
  }

  protected text(tag: string): string {
    return readableTextColor(this.color(tag));
  }
}
