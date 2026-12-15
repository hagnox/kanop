// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

/** A per-story count from a grouped query (comments, citing doc pages). */
public record StoryCount(Long storyId, Long count) {
}
