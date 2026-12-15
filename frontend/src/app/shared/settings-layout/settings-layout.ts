// SPDX-License-Identifier: AGPL-3.0-only
import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterOutlet } from '@angular/router';

/** Route `data.settingsFrame` of a `SettingsLayout` route. */
export interface SettingsFrame {
  /** `data-testid` of the frame. */
  testId: string;
}

/**
 * Frame of every settings area, the settings hub (`/settings`) and the project settings
 * (`/projects/:id/settings`): one page width and the same header place, so the pages look the
 * same and never move between them. Each page brings its own header, named like its sidebar entry.
 * Their navigation is the sidebar of the shell.
 */
@Component({
  imports: [RouterOutlet],
  selector: 'kn-settings-layout',
  styleUrl: './settings-layout.scss',
  templateUrl: './settings-layout.html',
})
export class SettingsLayout {
  protected readonly frame = inject(ActivatedRoute).snapshot.data['settingsFrame'] as SettingsFrame;
}
