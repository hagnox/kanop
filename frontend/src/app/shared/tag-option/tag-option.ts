// SPDX-License-Identifier: AGPL-3.0-only
import { Component, input } from '@angular/core';
import { Tag } from '../../model/tag';

/** A catalogue tag in a dropdown: its colour dot, then its name. */
@Component({
  selector: 'kn-tag-option',
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-inline-size: 0;
    }

    .swatch {
      flex: none;
      inline-size: 0.75rem;
      block-size: 0.75rem;
      border-radius: 50%;
    }

    .name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
  template: `<span class="swatch" aria-hidden="true" [style.background]="tag().color"></span
    ><span class="name">{{ tag().name }}</span>`,
})
export class TagOption {
  readonly tag = input.required<Tag>();
}
