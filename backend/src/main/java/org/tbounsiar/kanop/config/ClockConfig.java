// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class ClockConfig {

    @Bean
    public Clock clock(KanopProperties properties) {
        String zone = properties.reports().timeZone();
        return Clock.system(zone == null || zone.isBlank() ? ZoneId.systemDefault() : ZoneId.of(zone));
    }
}
