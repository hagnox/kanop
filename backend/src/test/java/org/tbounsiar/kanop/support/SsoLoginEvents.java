// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.auth.external.SsoLoginEvent;

// Records the SSO login events published during a scenario.
@Component
public class SsoLoginEvents {

    private final List<SsoLoginEvent> received = new CopyOnWriteArrayList<>();

    @EventListener
    public void on(SsoLoginEvent event) {
        received.add(event);
    }

    public List<SsoLoginEvent> received() {
        return received;
    }

    public void clear() {
        received.clear();
    }
}
