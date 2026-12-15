// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input, linkedSignal, model } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiSlider } from '@taiga-ui/core';
import { fromHsv, Hsv, parseHex, toHex, toHsv } from '../../core/color/color-space';
import { DEFAULT_FEATURE_COLOR } from '../../model/backlog';

/** Where the area starts when there is no colour yet: the default blue, not black. */
const START: Hsv = toHsv(parseHex(DEFAULT_FEATURE_COLOR)!);
const STEP = 0.01;
const BIG_STEP = 0.1;
const BIG_HUE_STEP = 36;
const HUE_KEYS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
};

const clamp = (value: number): number => Math.min(1, Math.max(0, value));
const percent = (value: number): number => Math.round(value * 100);

/**
 * A saturation / brightness area over a hue slider, bound to a `#rrggbb` code. Taiga UI 5 has no visual
 * colour picker (only `InputColor`, which opens the browser's own), so the area is drawn here.
 */
@Component({
  imports: [TranslocoPipe, TuiSlider],
  selector: 'kn-color-spectrum',
  styleUrl: './color-spectrum.scss',
  templateUrl: './color-spectrum.html',
})
export class ColorSpectrum {
  /** Lowercase `#rrggbb`; anything else leaves the area where it was. */
  readonly value = model('');
  readonly testId = input.required<string>();

  /**
   * Kept while the code still matches it, so the area does not jump when rounding to a hex code moves
   * it slightly; a grey, black or white keeps the hue (and black the saturation) it came from.
   */
  protected readonly hsv = linkedSignal<string, Hsv>({
    source: this.value,
    computation: (hex, previous) => {
      const rgb = parseHex(hex);
      if (!rgb) {
        return previous?.value ?? START;
      }
      if (!previous) {
        return toHsv(rgb);
      }
      if (toHex(fromHsv(previous.value)) === hex.toLowerCase()) {
        return previous.value;
      }
      const next = toHsv(rgb);
      if (next.v === 0) {
        return { ...previous.value, v: 0 };
      }
      return next.s === 0 ? { ...next, h: previous.value.h } : next;
    },
  });

  /** No colour yet: the area shows the spectrum without pretending a colour is picked. */
  protected readonly empty = computed(() => !parseHex(this.value()));

  protected readonly hue = computed(() => Math.round(this.hsv().h) % 360);
  protected readonly hueColor = computed(() => toHex(fromHsv({ h: this.hsv().h, s: 1, v: 1 })));
  protected readonly color = computed(() => toHex(fromHsv(this.hsv())));
  protected readonly saturation = computed(() => percent(this.hsv().s));
  protected readonly brightness = computed(() => percent(this.hsv().v));

  protected setHue(event: Event): void {
    this.update({ ...this.hsv(), h: Number((event.target as HTMLInputElement).value) });
  }

  /** The hue slider takes ten times bigger steps with Shift, like the area. */
  protected hueKeyDown(event: KeyboardEvent): void {
    const direction = HUE_KEYS[event.key];
    if (!event.shiftKey || !direction) {
      return;
    }
    event.preventDefault();
    const h = Math.min(359, Math.max(0, this.hue() + direction * BIG_HUE_STEP));
    this.update({ ...this.hsv(), h });
  }

  protected pointerDown(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    const area = event.currentTarget as HTMLElement;
    area.setPointerCapture?.(event.pointerId);
    area.focus();
    this.pointTo(event, area);
    event.preventDefault();
  }

  protected pointerMove(event: PointerEvent): void {
    const area = event.currentTarget as HTMLElement;
    if (area.hasPointerCapture?.(event.pointerId)) {
      this.pointTo(event, area);
    }
  }

  protected keyDown(event: KeyboardEvent): void {
    const step = event.shiftKey ? BIG_STEP : STEP;
    const { s, v } = this.hsv();
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [s - step, v],
      ArrowRight: [s + step, v],
      ArrowUp: [s, v + step],
      ArrowDown: [s, v - step],
      PageUp: [s, v + BIG_STEP],
      PageDown: [s, v - BIG_STEP],
      Home: [0, v],
      End: [1, v],
    };
    const move = moves[event.key];
    if (!move) {
      return;
    }
    event.preventDefault();
    this.update({ ...this.hsv(), s: clamp(move[0]), v: clamp(move[1]) });
  }

  private pointTo(event: PointerEvent, area: HTMLElement): void {
    const box = area.getBoundingClientRect();
    if (!box.width || !box.height) {
      return;
    }
    this.update({
      ...this.hsv(),
      s: clamp((event.clientX - box.left) / box.width),
      v: clamp(1 - (event.clientY - box.top) / box.height),
    });
  }

  private update(hsv: Hsv): void {
    this.hsv.set(hsv);
    this.value.set(toHex(fromHsv(hsv)));
  }
}
