// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, effect, input, signal, untracked } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiAutoFocus } from '@taiga-ui/cdk';
import { TuiButton, TuiDropdown, TuiError, TuiLabel } from '@taiga-ui/core';
import { TuiInputColor } from '@taiga-ui/kit';
import { map, startWith, switchMap } from 'rxjs';
import { OWN_PALETTE } from '../../core/color/color-palette';
import { COLOR_PATTERN } from '../../model/backlog';
import { PaletteColor } from '../../model/palette-color';
import { ColorSpectrum } from '../color-spectrum/color-spectrum';
import { ColorSwatches } from '../color-swatches/color-swatches';

/** The control of an optional colour field: empty means no colour. */
export function optionalColorControl(value = ''): FormControl<string> {
  return new FormControl(value, {
    nonNullable: true,
    validators: [Validators.pattern(COLOR_PATTERN)],
  });
}

let nextId = 0;

/**
 * The colour field of every form: palette swatches first, "None" when the colour is optional, and an
 * "Other colour" button whose dropdown holds a visual picker and the only place a hex code can be typed.
 */
@Component({
  imports: [
    ColorSpectrum,
    ColorSwatches,
    ReactiveFormsModule,
    TranslocoPipe,
    TuiAutoFocus,
    TuiButton,
    TuiDropdown,
    TuiError,
    TuiInputColor,
    TuiLabel,
  ],
  selector: 'kn-color-picker',
  styleUrl: './color-picker.scss',
  templateUrl: './color-picker.html',
})
export class ColorPicker {
  readonly control = input.required<FormControl<string>>();
  readonly label = input.required<string>();
  readonly testId = input.required<string>();
  readonly error = input<string | null>(null);
  /** An empty value means no colour: "None" is offered and no required mark is shown. */
  readonly optional = input(false);
  readonly palette = input<readonly PaletteColor[]>(OWN_PALETTE);
  /** False where the server accepts only the palette (catalogue tags). */
  readonly allowOther = input(true);

  protected readonly labelId = `kn-color-picker-${nextId++}`;
  protected readonly open = signal(false);
  /** The hex code typed in the dropdown; copied to the field's control once it is a full colour. */
  protected readonly code = new FormControl('', { nonNullable: true });
  /** The code as the spectrum sees it, so dragging there and typing here move each other. */
  protected readonly codeValue = signal('');

  private readonly state = toSignal(
    toObservable(this.control).pipe(
      switchMap((control) =>
        control.events.pipe(
          startWith(null),
          map(() => ({ value: control.value, disabled: control.disabled })),
        ),
      ),
    ),
    { initialValue: { value: '', disabled: false } },
  );

  protected readonly selected = computed(() => this.state().value.toLowerCase());
  protected readonly disabled = computed(() => this.state().disabled);
  /** A colour outside the palette: the "Other colour" button shows it as the current choice. */
  protected readonly other = computed(() => {
    const value = this.selected();
    return COLOR_PATTERN.test(value) && !this.palette().some((color) => color.value === value)
      ? value
      : null;
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        const value = untracked(this.selected);
        this.code.setValue(value, { emitEvent: false });
        this.codeValue.set(value);
      }
    });
    this.code.valueChanges.subscribe((value) => {
      this.codeValue.set(value);
      const color = value.toLowerCase();
      if (COLOR_PATTERN.test(color) && color !== this.selected()) {
        this.pick(color);
      }
    });
  }

  protected pick(value: string): void {
    const control = this.control();
    control.setValue(value);
    control.markAsDirty();
  }
}
