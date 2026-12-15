// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;

@Primary
@Component
public class TestClock extends Clock {

    private final ZoneId zone = ZoneId.systemDefault();
    private volatile Instant fixed;

    public void setToday(LocalDate date) {
        fixed = date.atTime(LocalTime.NOON).atZone(zone).toInstant();
    }

    public void set(Instant instant) {
        fixed = instant;
    }

    // Rates and expiries computed from the clock then stay where they are.
    public void stop() {
        fixed = Instant.now();
    }

    public void advance(Duration duration) {
        fixed = instant().plus(duration);
    }

    public void reset() {
        fixed = null;
    }

    @Override
    public ZoneId getZone() {
        return zone;
    }

    @Override
    public Clock withZone(ZoneId other) {
        return fixed == null ? Clock.system(other) : Clock.fixed(fixed, other);
    }

    @Override
    public Instant instant() {
        return fixed == null ? Instant.now() : fixed;
    }
}
