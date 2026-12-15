// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.event.StateChangeCause;
import org.tbounsiar.kanop.api.event.StoryStateChangedEvent;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.auth.CurrentUser;

@Component
@RequiredArgsConstructor
public class StoryTransitions {

    private final ApplicationEventPublisher events;

    public void change(Story story, StoryState to) {
        change(story, to, null);
    }

    public void change(Story story, StoryState to, StateChangeCause cause) {
        StoryState from = story.getState();
        story.setState(to);
        if (from != to) {
            events.publishEvent(new StoryStateChangedEvent(story.getId(), story.getProject().getId(), from, to,
                    CurrentUser.idOrNull(), StateChangeCause.orCurrent(cause)));
        }
    }
}
