// SPDX-License-Identifier: AGPL-3.0-only
import { neighbourOf } from './neighbour';

describe('neighbourOf', () => {
  const a = { id: 1 };
  const b = { id: 2 };
  const c = { id: 3 };

  it('returns the previous and next item in the list holding the selection', () => {
    expect(neighbourOf([[a], [b, c]], 2, 1)).toBe(c);
    expect(neighbourOf([[a], [b, c]], 3, -1)).toBe(b);
  });

  it('does not cross list boundaries', () => {
    expect(neighbourOf([[a], [b, c]], 2, -1)).toBeNull();
    expect(neighbourOf([[a], [b, c]], 1, 1)).toBeNull();
  });

  it('returns null without a listed selection', () => {
    expect(neighbourOf([[a]], null, 1)).toBeNull();
    expect(neighbourOf([[a]], 9, 1)).toBeNull();
  });
});
