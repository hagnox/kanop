// SPDX-License-Identifier: AGPL-3.0-only
import { Signal, computed } from '@angular/core';
import { Feature } from '../../model/backlog';

/** Feature of an item by its `featureId`, from a feature list signal (cards show its band and chip). */
export function featureLookup(
  features: () => readonly Feature[],
): Signal<(featureId: number | null) => Feature | null> {
  return computed(() => {
    const byId = new Map(features().map((feature) => [feature.id, feature]));
    return (featureId) => (featureId === null ? null : (byId.get(featureId) ?? null));
  });
}
