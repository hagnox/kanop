// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.common.net.HostResolver;

// No DNS in tests: IP literals resolve to themselves, names to the addresses a scenario registered, else
// to those of a fixed test zone (the hosts the scripting test scripts call). A name can be made to hang,
// like a resolver that never answers, until the scenario releases it.
@Primary
@Component
public class StubHostResolver implements HostResolver {

    private static final long MAX_HANG_SECONDS = 30;
    private static final Map<String, String> ZONE = Map.of(
            "crm.example.test", "93.184.215.14",
            "idm.example.test", "93.184.215.14",
            "hold.example.test", "93.184.215.14",
            "local.example.test", "127.0.0.1");

    private final Map<String, List<InetAddress>> names = new ConcurrentHashMap<>();
    private final Map<String, CountDownLatch> hanging = new ConcurrentHashMap<>();

    @Override
    public List<InetAddress> resolve(String host) throws UnknownHostException {
        CountDownLatch latch = hanging.get(host);
        if (latch != null) {
            try {
                latch.await(MAX_HANG_SECONDS, TimeUnit.SECONDS);
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                throw new UnknownHostException(host);
            }
        }
        List<InetAddress> registered = names.get(host);
        if (registered != null) {
            return registered;
        }
        if (ZONE.containsKey(host)) {
            return List.of(InetAddress.getByName(ZONE.get(host)));
        }
        if (host.startsWith("[") || host.chars().allMatch(c -> c == '.' || Character.isDigit(c))) {
            return List.of(InetAddress.getAllByName(host));
        }
        throw new UnknownHostException(host);
    }

    public void register(String host, List<String> addresses) throws UnknownHostException {
        List<InetAddress> resolved = new ArrayList<>();
        for (String address : addresses) {
            resolved.add(InetAddress.getByName(address));
        }
        names.put(host, List.copyOf(resolved));
    }

    public void hang(String host) {
        hanging.put(host, new CountDownLatch(1));
    }

    public void release() {
        hanging.values().forEach(CountDownLatch::countDown);
        hanging.clear();
    }

    public void clear() {
        release();
        names.clear();
    }
}
