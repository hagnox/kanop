// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;

/** One state change of a story's history, with the story it belongs to. */
public record StoryStateChange(Long storyId, int uid, String name, String state, Instant at) {
}
