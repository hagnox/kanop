// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common.net;

import java.io.IOException;
import java.net.InetAddress;
import java.net.URI;
import java.time.Duration;

// One GET over TLS to an address already checked by the caller; the URI only names the host (SNI and
// certificate check) and the path.
public interface HttpsExchange {

    // body is null for any status other than 200; location is the raw Location header, null when absent.
    record Response(int status, String location, byte[] body) {
    }

    Response get(InetAddress address, URI uri, int maxBytes, Duration timeout) throws IOException, RemoteFetchException;
}
