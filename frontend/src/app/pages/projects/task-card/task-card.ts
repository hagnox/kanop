// SPDX-License-Identifier: AGPL-3.0-only
import { LocalizedNumberPipe } from '../../../core/i18n/localized-number-pipe';
import { PluralKeyPipe } from '../../../core/i18n/plural-key-pipe';
import { BoardColumn, columnKey } from '../../../model/board-column';
import { ClampHint } from '../../../shared/clamp-hint/clamp-hint';
import { FeatureChip } from '../../../shared/feature-chip/feature-chip';
import { NoteTags } from '../../../shared/note-tags/note-tags';
import {
  Component,
  DestroyRef,
  Injector,
  TemplateRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  TUI_BREAKPOINT,
  TuiButton,
  TuiDataList,
  TuiDropdown,
  TuiHint,
  TuiIcon,
} from '@taiga-ui/core';
import { PhoneSheet } from '../../../core/menu/phone-sheet';
import { ColumnNamePipe } from '../../../core/board/column-name-pipe';
import { TaskCommand } from '../../../core/board/task-commands';
import { RowTarget, TaskActions, moveTargets } from '../../../core/board/task-rules';
import { Feature } from '../../../model/backlog';
import { Task, TaskType } from '../../../model/task';
import { ownColor, ownTextColor } from '../../../core/color/own-color';
import { userName } from '../../../model/user';
import { UserAvatar } from '../../../shared/user-avatar/user-avatar';

interface CommandItem {
  command: TaskCommand;
  label: string;
  icon: string;
}

/** What the menu shows: everything, or on a phone one of its move lists, reached from the first. */
type MenuPage = 'main' | 'columns' | 'rows';

const TYPE_ICONS: Record<TaskType, string> = {
  STORY: '@tui.square-check',
  RECURRENT: '@tui.repeat',
  URGENT: '@tui.zap',
};

@Component({
  imports: [
    PluralKeyPipe,
    LocalizedNumberPipe,
    ClampHint,
    ColumnNamePipe,
    FeatureChip,
    NgTemplateOutlet,
    NoteTags,
    TranslocoPipe,
    TuiButton,
    TuiDataList,
    TuiDropdown,
    TuiHint,
    TuiIcon,
    UserAvatar,
  ],
  selector: 'kn-task-card',
  styleUrl: './task-card.scss',
  templateUrl: './task-card.html',
})
export class TaskCard {
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly breakpoint = inject(TUI_BREAKPOINT);

  readonly task = input.required<Task>();
  readonly actions = input.required<TaskActions>();
  readonly index = input(0);
  readonly count = input(1);
  /** Scrum board columns, in display order, and the one the task sits in. */
  readonly columns = input<BoardColumn[]>([]);
  readonly column = input<BoardColumn | null>(null);
  /** Other rows (stories, lanes) the task can move to. */
  readonly rowTargets = input<RowTarget[]>([]);
  /** The task is the one shown in the details drawer. */
  readonly selected = input(false);
  /** Feature of the parent story: the card's band and chip. */
  readonly feature = input<Feature | null>(null);
  readonly open = output<Task>();
  readonly moveTo = output<BoardColumn>();
  readonly moveToRow = output<RowTarget>();
  readonly moveRank = output<-1 | 1>();
  readonly command = output<TaskCommand>();

  /**
   * Pixels: the menu scrolls past this height, with real story names it is long. Taiga also keeps
   * it within the room left in the viewport; 320 hid Delete below the fold on any screen.
   */
  protected readonly menuMaxHeight = 640;
  protected readonly menuOpen = signal(false);
  /**
   * On a phone the menu did not fit above nor below a card in the middle of the screen: it
   * scrolled and hid Delete. There it opens in a dialog, and the move lists open in its place, one
   * at a time, from an entry each, so its first page stays short.
   */
  protected readonly phone = computed(() => this.breakpoint() === 'mobile');
  private readonly menuPage = signal<MenuPage>('main');
  protected readonly page = computed<MenuPage>(() => (this.phone() ? this.menuPage() : 'main'));
  private readonly menuTemplate = viewChild.required<TemplateRef<unknown>>('menu');
  private readonly sheet = new PhoneSheet();
  private pageSwitch: ReturnType<typeof setTimeout> | undefined;
  /** The parent story's feature colour. */
  protected readonly band = computed(() => this.feature()?.color ?? null);
  /** The task's own colour, whatever its type: the card is filled with it like a story's. */
  protected readonly own = computed(() => ownColor(this.task().color));
  protected readonly ownText = computed(() => ownTextColor(this.own()));
  protected readonly typeIcon = computed(() => TYPE_ICONS[this.task().type]);
  protected readonly showRemaining = computed(() => this.task().state !== 'DONE');
  protected readonly urgent = computed(() => this.task().type === 'URGENT');
  protected readonly targets = computed(() =>
    moveTargets(this.columns(), this.column(), this.actions()),
  );
  protected readonly rows = computed(() => (this.actions().changeState ? this.rowTargets() : []));
  protected readonly canUp = computed(() => this.actions().rank && this.index() > 0);
  protected readonly canDown = computed(
    () => this.actions().rank && this.index() < this.count() - 1,
  );
  /** Legacy order: take, copy, turn into story, block; delete comes last, on its own. */
  protected readonly commands = computed<CommandItem[]>(() => {
    const actions = this.actions();
    const blocked = this.task().blocked;
    const items: (CommandItem | false)[] = [
      actions.take && { command: 'take', label: 'board.detail.take', icon: '@tui.hand' },
      actions.release && {
        command: 'release',
        label: 'board.detail.release',
        icon: '@tui.user-minus',
      },
      actions.copy && { command: 'copy', label: 'board.detail.copy', icon: '@tui.copy' },
      actions.turnIntoStory && {
        command: 'turnIntoStory',
        label: 'board.detail.turnIntoStory',
        icon: '@tui.bookmark',
      },
      actions.moveToStory && {
        command: 'moveToStory',
        label: 'board.detail.moveToStory',
        icon: '@tui.corner-down-right',
      },
      actions.block && {
        command: 'toggleBlocked',
        label: blocked ? 'board.detail.unblock' : 'board.detail.block',
        icon: blocked ? '@tui.lock-open' : '@tui.lock',
      },
    ];
    return items.filter((item): item is CommandItem => item !== false);
  });
  protected readonly hasMenu = computed(
    () =>
      this.commands().length > 0 ||
      this.actions().remove ||
      this.targets().length > 0 ||
      this.rows().length > 0 ||
      this.canUp() ||
      this.canDown(),
  );
  protected readonly responsibleName = computed(() => {
    const user = this.task().responsible;
    return user ? userName(user) : this.transloco.translate('board.task.unassigned');
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.pageSwitch));
  }

  protected toggleMenu(open: boolean): void {
    this.menuOpen.set(open);
    this.menuPage.set('main');
    if (!open) {
      this.sheet.close(null);
    }
  }

  protected openSheet(): void {
    this.toggleMenu(true);
    this.sheet.show(
      this.menuTemplate(),
      this.transloco.translate('board.task.menu', { name: this.task().name }),
      () => this.toggleMenu(false),
    );
  }

  /** Shows a move list, or the first page again, and keeps the keyboard focus in the menu. */
  protected showPage(page: MenuPage): void {
    // The option clicked goes with its page: switched during the click, the click seemed to land
    // outside the menu (on a removed element), which closes it. The switch waits for the click.
    clearTimeout(this.pageSwitch);
    this.pageSwitch = setTimeout(() => {
      const from = this.menuPage();
      this.menuPage.set(page);
      const focus = page === 'main' ? `${this.testId()}-${from}` : `${this.testId()}-back`;
      afterNextRender(
        () => this.document.querySelector<HTMLElement>(`[data-testid="${focus}"]`)?.focus(),
        { injector: this.injector },
      );
    });
  }

  /** Escape on a move list goes back to the first page; on the first page it closes the menu. */
  protected backOnEscape(event: Event): void {
    if (this.page() === 'main') {
      return;
    }
    // Both: the dialog closes on an Escape keydown that reaches the document unhandled, or on the
    // close request the browser sends as its default action.
    event.preventDefault();
    event.stopPropagation();
    this.showPage('main');
  }

  private testId(): string {
    return `kn-task-card-${this.task().uid}`;
  }

  protected pick(column: BoardColumn): void {
    this.moveTo.emit(column);
    this.toggleMenu(false);
  }

  protected pickRow(row: RowTarget): void {
    this.moveToRow.emit(row);
    this.toggleMenu(false);
  }

  protected moveKey(column: BoardColumn): string {
    return columnKey(this.columns(), column);
  }

  protected run(command: TaskCommand): void {
    this.menuOpen.set(false);
    this.menuPage.set('main');
    this.sheet.close(
      this.document.querySelector<HTMLElement>(`[data-testid="${this.testId()}-menu"]`),
      () => this.command.emit(command),
    );
  }

  protected shift(direction: -1 | 1): void {
    this.moveRank.emit(direction);
    this.toggleMenu(false);
  }
}
