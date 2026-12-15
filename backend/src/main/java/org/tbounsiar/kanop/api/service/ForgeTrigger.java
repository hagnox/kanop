// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.tbounsiar.kanop.api.event.StateChangeCause;

/**
 * A forge event on a verified link that may move its story or task (exactly one of storyId and taskId),
 * if the project opted in to the rule of the cause's kind. actorId is the link's verified author.
 */
public record ForgeTrigger(Long projectId, Long storyId, Long taskId, Long actorId, StateChangeCause cause) {
}
