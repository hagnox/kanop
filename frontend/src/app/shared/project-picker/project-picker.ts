// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  TuiDataList,
  TuiDropdown,
  TuiFilterByInputPipe,
  TuiHint,
  TuiLabel,
  TuiTextfield,
} from '@taiga-ui/core';
import { TuiChevron, TuiInputChip, TuiMultiSelect } from '@taiga-ui/kit';
import { ProjectSummary } from '../../model/project';

/** Chips picking projects from a list; an empty selection is shown with the `allText` placeholder. */
@Component({
  imports: [
    ReactiveFormsModule,
    TuiChevron,
    TuiDataList,
    TuiDropdown,
    TuiFilterByInputPipe,
    TuiHint,
    TuiInputChip,
    TuiLabel,
    TuiMultiSelect,
    TuiTextfield,
  ],
  selector: 'kn-project-picker',
  templateUrl: './project-picker.html',
  styleUrl: './project-picker.scss',
})
export class ProjectPicker {
  readonly control = input.required<FormControl<number[]>>();
  readonly projects = input.required<readonly ProjectSummary[]>();
  readonly label = input.required<string>();
  readonly allText = input.required<string>();
  readonly noneText = input.required<string>();
  /** Text of a chosen project missing from `projects` (one the user can no longer see). */
  readonly unknownText = input.required<(id: number) => string>();
  readonly testId = input.required<string>();
  /** Why a project cannot be picked (it is then shown disabled with the reason), null when it can. */
  readonly unavailable = input<(id: number) => string | null>(() => null);

  protected readonly projectLabel = computed(() => {
    const projects = this.projects();
    const unknown = this.unknownText();
    return (id: number): string => {
      const project = projects.find((candidate) => candidate.id === id);
      return project ? `${project.pkey} · ${project.name}` : unknown(id);
    };
  });
  /** A project already chosen stays selectable, so that it can be removed. */
  protected optionDisabled(id: number): boolean {
    return this.unavailable()(id) !== null && !this.control().value.includes(id);
  }
  protected readonly projectIds = computed(() => this.projects().map((project) => project.id));
}
