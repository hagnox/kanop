// SPDX-License-Identifier: AGPL-3.0-only
import { signal } from '@angular/core';
import { feature } from './testing';
import { featureLookup } from './feature-lookup';

describe('featureLookup', () => {
  it('finds a feature by id, null without id or for an unknown one, and follows the list', () => {
    const features = signal([feature({ id: 3 })]);
    const featureOf = featureLookup(features);
    expect(featureOf()(3)?.id).toBe(3);
    expect(featureOf()(null)).toBeNull();
    expect(featureOf()(9)).toBeNull();
    features.set([feature({ id: 9 })]);
    expect(featureOf()(9)?.id).toBe(9);
  });
});
