// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.binder.MeterBinder;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** {@code kanop_sse_connections} on the Prometheus endpoint; no label, so no user shows in it. */
@Component
@RequiredArgsConstructor
class EventStreamMetrics implements MeterBinder {

    private final EventStreams streams;

    @Override
    public void bindTo(MeterRegistry registry) {
        Gauge.builder("kanop.sse.connections", streams, EventStreams::openCount)
                .description("Event streams (server-sent events) open on this node")
                .register(registry);
    }
}
