// SPDX-License-Identifier: AGPL-3.0-only
import {
  Component,
  OutputEmitterRef,
  TemplateRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TUI_BREAKPOINT, TuiButton, TuiDataList, TuiDropdown, TuiHint } from '@taiga-ui/core';
import { TuiBadge, TuiProgress } from '@taiga-ui/kit';
import { TuiBlockStatus } from '@taiga-ui/layout';
import { PhoneSheet } from '../../../core/menu/phone-sheet';
import { PluralKeyPipe } from '../../../core/i18n/plural-key-pipe';
import { formatRange } from '../../../core/planning/format';
import { ReleaseActions } from '../../../core/planning/planning-rules';
import { Release, planningStateAppearance, planningStateIcon } from '../../../model/planning';

@Component({
  imports: [
    PluralKeyPipe,
    TranslocoPipe,
    TuiBadge,
    TuiBlockStatus,
    TuiButton,
    TuiDataList,
    TuiDropdown,
    TuiHint,
    TuiProgress,
  ],
  selector: 'kn-release-list',
  styleUrl: './release-list.scss',
  templateUrl: './release-list.html',
})
export class ReleaseList {
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);
  private readonly breakpoint = inject(TUI_BREAKPOINT);
  private readonly lang = toSignal(this.transloco.langChanges$, {
    initialValue: this.transloco.getActiveLang(),
  });

  readonly releases = input.required<Release[]>();
  readonly actions = input.required<Map<number, ReleaseActions>>();
  readonly selectedId = input<number | null>(null);
  readonly select = output<Release>();
  readonly edit = output<Release>();
  readonly remove = output<Release>();
  readonly activate = output<Release>();
  readonly close = output<Release>();
  readonly reopen = output<Release>();
  readonly details = output<Release>();
  readonly generateNotes = output<Release>();
  /** Both apply to the selected release, whose sprints the page holds. */
  readonly createSprint = output<Release>();
  readonly generateSprints = output<Release>();
  readonly autoPlan = output<Release>();
  readonly unplanAll = output<Release>();

  protected readonly openMenu = signal<number | null>(null);
  /**
   * On a phone the menu, taller than the room below a release card low on the screen, opened
   * over the card. There it opens in a dialog, like the task card menu.
   */
  protected readonly phone = computed(() => this.breakpoint() === 'mobile');
  private readonly sheet = new PhoneSheet();
  protected readonly appearance = planningStateAppearance;
  protected readonly icon = planningStateIcon;
  protected readonly ordered = computed(() =>
    [...this.releases()].sort((a, b) => a.orderNumber - b.orderNumber),
  );

  protected choose(action: OutputEmitterRef<Release>, release: Release): void {
    this.setMenu(release.id, false);
    this.sheet.close(
      this.document.querySelector<HTMLElement>(`[data-testid="kn-release-${release.id}-menu"]`),
      () => action.emit(release),
    );
  }

  protected openSheet(menu: TemplateRef<unknown>, release: Release): void {
    this.setMenu(release.id, true);
    this.sheet.show(
      menu,
      this.transloco.translate('planning.releases.menu', { name: release.name }),
      () => this.setMenu(release.id, false),
    );
  }

  protected setMenu(id: number, open: boolean): void {
    this.openMenu.update((current) => (open ? id : current === id ? null : current));
  }

  protected range(release: Release): string {
    return formatRange(release.startDate, release.endDate, this.lang());
  }

  protected progress(release: Release): number {
    const planned = release.plannedEffort ?? 0;
    return planned > 0 ? Math.round(((release.doneEffort ?? 0) / planned) * 100) : 0;
  }

  protected actionsOf(release: Release): ReleaseActions | undefined {
    return this.actions().get(release.id);
  }
}
