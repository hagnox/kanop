// SPDX-License-Identifier: AGPL-3.0-only
import { PaletteColor } from '../../model/palette-color';

/**
 * The colours a catalogue tag may take, in the backend's order (`Tag.PALETTE`): the first seven are
 * the colours free tags used to get from their name, so migrated tags keep theirs.
 */
export const TAG_PALETTE: readonly PaletteColor[] = [
  { value: '#ff6b1c', name: 'orange' },
  { value: '#27d285', name: 'green' },
  { value: '#297afc', name: 'blue' },
  { value: '#c88cff', name: 'purple' },
  { value: '#ff3e33', name: 'red' },
  { value: '#00bae8', name: 'cyan' },
  { value: '#a0522d', name: 'brown' },
  { value: '#ffcc01', name: 'yellow' },
  { value: '#e6007e', name: 'magenta' },
  { value: '#2e7d32', name: 'darkGreen' },
  { value: '#3f51b5', name: 'indigo' },
  { value: '#78909c', name: 'grey' },
];
