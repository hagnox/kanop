// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.event.EntityChangedEvent;
import org.tbounsiar.kanop.config.KanopProperties;

// A plain listener: EntityChangedEvent is only ever published after the commit, from the commit callback,
// where a transactional listener would not run any more.
@Component
@RequiredArgsConstructor
public class DomainEventRelay {

    private final EventBus bus;
    private final KanopProperties properties;

    @EventListener
    public void onChange(EntityChangedEvent event) {
        if (properties.push().enabled()) {
            bus.publish(event);
        }
    }
}
