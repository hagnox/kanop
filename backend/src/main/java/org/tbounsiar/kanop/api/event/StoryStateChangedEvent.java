// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

import org.tbounsiar.kanop.api.model.StoryState;

public record StoryStateChangedEvent(Long storyId, Long projectId, StoryState from, StoryState to, Long actorId,
                                     StateChangeCause cause) {
}
