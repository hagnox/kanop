// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import org.tbounsiar.kanop.api.model.StoryState;

/** The number of stories in one state, from a grouped query. */
public record StateCount(StoryState state, Long count) {
}
