// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.io.IOException;
import java.net.InetAddress;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.common.net.HttpsExchange;
import org.tbounsiar.kanop.common.net.PinnedHttpsExchange;
import org.tbounsiar.kanop.common.net.RemoteFetchException;

// Stands in for the remote picture hosts: canned responses by URL, 404 otherwise. Every request that
// got past the address guard is recorded, so a scenario can prove a refused URL was never contacted.
// A URL can instead be served by a local server dripping its TLS handshake, through the real exchange.
@Primary
@Component
public class StubHttpsExchange implements HttpsExchange, DisposableBean {

    private final Map<String, Response> responses = new ConcurrentHashMap<>();
    private final Map<String, DripServer> drips = new ConcurrentHashMap<>();
    private final List<URI> requested = new CopyOnWriteArrayList<>();
    private final PinnedHttpsExchange real;

    public StubHttpsExchange(PinnedHttpsExchange real) {
        this.real = real;
    }

    @Override
    public Response get(InetAddress address, URI uri, int maxBytes, Duration timeout)
            throws IOException, RemoteFetchException {
        requested.add(uri);
        DripServer drip = drips.get(uri.toString());
        if (drip != null) {
            return real.get(drip.address(), uri, maxBytes, timeout);
        }
        Response response = responses.getOrDefault(uri.toString(), new Response(404, null, null));
        if (response.body() != null && response.body().length > maxBytes) {
            throw new RemoteFetchException(RemoteFetchException.Reason.TOO_LARGE);
        }
        return response;
    }

    public void serve(String url, byte[] body) {
        responses.put(url, new Response(200, null, body));
    }

    public void answer(String url, int status) {
        responses.put(url, new Response(status, null, null));
    }

    public void redirect(String url, String location) {
        responses.put(url, new Response(302, location, null));
    }

    public void dripTlsHandshake(String url) throws IOException {
        drips.put(url, DripServer.start(DripServer.TLS_RECORD_HEADER));
    }

    public List<URI> requested() {
        return requested;
    }

    public void clear() throws IOException {
        responses.clear();
        requested.clear();
        closeDrips();
    }

    @Override
    public void destroy() throws IOException {
        closeDrips();
    }

    private void closeDrips() throws IOException {
        for (DripServer drip : drips.values()) {
            drip.close();
        }
        drips.clear();
    }
}
