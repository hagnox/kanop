// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.tbounsiar.kanop.api.event.StateChangeCause;
import org.tbounsiar.kanop.api.model.StoryState;

public record StoryNotice(Kind kind, Long storyId, Long actorId, Long commentId, StoryState from, StoryState to,
                          StateChangeCause cause) {

    public enum Kind {
        COMMENT_ADDED, COMMENT_EDITED, STATE_CHANGED
    }

    static StoryNotice comment(Kind kind, Long storyId, Long actorId, Long commentId) {
        return new StoryNotice(kind, storyId, actorId, commentId, null, null, null);
    }

    static StoryNotice stateChanged(Long storyId, Long actorId, StoryState from, StoryState to,
                                    StateChangeCause cause) {
        return new StoryNotice(Kind.STATE_CHANGED, storyId, actorId, null, from, to, cause);
    }
}
