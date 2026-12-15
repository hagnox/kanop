// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common.net;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.time.Duration;
import java.util.Map;
import org.springframework.stereotype.Component;

// The picture GET over PinnedHttp, to the checked address on port 443.
@Component
public class PinnedHttpsExchange implements HttpsExchange {

    private final PinnedHttp http;

    public PinnedHttpsExchange(PinnedHttp http) {
        this.http = http;
    }

    @Override
    public Response get(InetAddress address, URI uri, int maxBytes, Duration timeout)
            throws IOException, RemoteFetchException {
        if (uri.getPort() != -1 && uri.getPort() != PublicHttpsClient.HTTPS_PORT) {
            throw new IOException("Only port 443 is allowed");
        }
        return get(new InetSocketAddress(address, PublicHttpsClient.HTTPS_PORT), uri, maxBytes, timeout);
    }

    // Also used by the tests to reach a local server under the name of the URI.
    public Response get(InetSocketAddress target, URI uri, int maxBytes, Duration timeout)
            throws IOException, RemoteFetchException {
        PinnedHttp.Response response = http.send(target, new PinnedHttp.Request("GET", uri,
                Map.of("Accept", "image/png, image/jpeg"), null), maxBytes, timeout);
        return new Response(response.status(), response.header("location"),
                response.status() == 200 ? response.body() : null);
    }
}
