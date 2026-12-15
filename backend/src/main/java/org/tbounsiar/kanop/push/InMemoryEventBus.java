// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.event.EntityChangedEvent;

@Component
public class InMemoryEventBus implements EventBus {

    private final List<Consumer<EntityChangedEvent>> subscribers = new CopyOnWriteArrayList<>();

    @Override
    public void publish(EntityChangedEvent event) {
        subscribers.forEach(subscriber -> subscriber.accept(event));
    }

    @Override
    public void subscribe(Consumer<EntityChangedEvent> subscriber) {
        subscribers.add(subscriber);
    }
}
