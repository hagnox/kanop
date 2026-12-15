// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common.net;

import java.io.IOException;
import java.net.InetAddress;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.net.URISyntaxException;
import java.time.Duration;
import java.util.Locale;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.common.net.AddressGuard.Scope;
import org.tbounsiar.kanop.common.net.RemoteFetchException.Reason;

// Downloads a resource named by an untrusted URL (SSRF guard): https on port 443 only, every resolved
// address must be public, the connection goes to the checked address (no second DNS lookup to rebind),
// redirects are followed by hand and checked again, one deadline covers DNS and the whole download.
@Component
public class PublicHttpsClient {

    public static final int MAX_URL_LENGTH = 2048;
    public static final int HTTPS_PORT = 443;
    static final int MAX_REDIRECTS = 3;
    static final Duration TIMEOUT = Duration.ofSeconds(5);

    private final AddressGuard guard;
    private final HttpsExchange exchange;

    public PublicHttpsClient(AddressGuard guard, HttpsExchange exchange) {
        this.guard = guard;
        this.exchange = exchange;
    }

    public byte[] get(String url, int maxBytes) throws RemoteFetchException {
        long deadline = System.nanoTime() + TIMEOUT.toNanos();
        URI uri = parse(url);
        for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
            InetAddress address = guard.resolve(uri.getHost(), Scope.PUBLIC, deadline);
            HttpsExchange.Response response;
            try {
                response = exchange.get(address, uri, maxBytes, remaining(deadline));
            } catch (SocketTimeoutException exception) {
                throw new RemoteFetchException(Reason.TIMEOUT);
            } catch (IOException exception) {
                throw new RemoteFetchException(Reason.IO);
            }
            if (response.status() == 200 && response.body() != null) {
                return response.body();
            }
            if (response.status() >= 500) {
                throw new RemoteFetchException(Reason.SERVER_ERROR);
            }
            if (response.status() / 100 != 3 || response.location() == null) {
                throw new RemoteFetchException(Reason.STATUS);
            }
            uri = parse(resolve(uri, response.location()));
        }
        throw new RemoteFetchException(Reason.TOO_MANY_REDIRECTS);
    }

    private static URI parse(String url) throws RemoteFetchException {
        if (url == null || url.length() > MAX_URL_LENGTH) {
            throw new RemoteFetchException(Reason.INVALID_URL);
        }
        try {
            URI uri = new URI(url);
            if (uri.getScheme() == null || !"https".equals(uri.getScheme().toLowerCase(Locale.ROOT))
                    || uri.getHost() == null || uri.getRawUserInfo() != null
                    || (uri.getPort() != -1 && uri.getPort() != HTTPS_PORT)) {
                throw new RemoteFetchException(Reason.INVALID_URL);
            }
            return uri;
        } catch (URISyntaxException exception) {
            throw new RemoteFetchException(Reason.INVALID_URL);
        }
    }

    private static String resolve(URI base, String location) throws RemoteFetchException {
        try {
            return base.resolve(new URI(location)).toString();
        } catch (URISyntaxException | IllegalArgumentException exception) {
            throw new RemoteFetchException(Reason.INVALID_URL);
        }
    }

    private static Duration remaining(long deadline) throws RemoteFetchException {
        long left = deadline - System.nanoTime();
        if (left <= 0) {
            throw new RemoteFetchException(Reason.TIMEOUT);
        }
        return Duration.ofNanos(left);
    }
}
