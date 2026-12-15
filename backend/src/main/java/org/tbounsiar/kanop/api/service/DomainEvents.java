// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.event.ItemChange;
import org.tbounsiar.kanop.api.event.ItemChangedEvent;
import org.tbounsiar.kanop.api.event.TimeboxChangedEvent;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.auth.CurrentUser;

@Component
@RequiredArgsConstructor
public class DomainEvents {

    private final ApplicationEventPublisher events;

    public void item(CommentTargetType type, ItemChange change, Long projectId, Long itemId, Object item) {
        events.publishEvent(new ItemChangedEvent(type, change, projectId, itemId, item, CurrentUser.idOrNull()));
    }

    public void timebox(TimeboxChangedEvent.Kind kind, TimeboxChangedEvent.Change change, Long projectId,
                        Long timeboxId, Object timebox) {
        events.publishEvent(new TimeboxChangedEvent(kind, change, projectId, timeboxId, timebox,
                CurrentUser.idOrNull()));
    }
}
