// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

/** The number of stories linked to an actor. */
public record ActorStoryCount(Long actorId, Long count) {
}
