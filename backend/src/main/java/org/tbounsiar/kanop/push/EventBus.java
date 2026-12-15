// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import java.util.function.Consumer;
import org.tbounsiar.kanop.api.event.EntityChangedEvent;

/**
 * Carries committed change events to the event streams of this node. The in-memory adapter serves a single
 * node; several nodes would need an adapter sharing the events (PostgreSQL LISTEN/NOTIFY), with items sent as
 * plain DTOs: a {@code ViewerSpecific} item is a function and stays local.
 */
public interface EventBus {

    void publish(EntityChangedEvent event);

    void subscribe(Consumer<EntityChangedEvent> subscriber);
}
