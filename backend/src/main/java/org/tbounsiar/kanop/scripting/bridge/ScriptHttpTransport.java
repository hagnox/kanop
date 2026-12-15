// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.bridge;

import java.io.IOException;
import java.net.InetAddress;
import java.net.URI;
import java.time.Duration;
import java.util.Map;

// Outbound HTTP for kanop.http, after the allowlist, address and secret checks.
public interface ScriptHttpTransport {

    // address is the checked address the connection must go to; timeout bounds the whole exchange.
    record Request(String method, URI uri, InetAddress address, Map<String, String> headers, byte[] body,
                   Duration timeout) {
    }

    record Response(int status, Map<String, String> headers, byte[] body) {
    }

    Response send(Request request, int maxBytes) throws IOException;

    class ResponseTooLargeException extends IOException {

        public ResponseTooLargeException() {
            super("Response too large");
        }
    }

    class HttpTimeoutException extends IOException {

        public HttpTimeoutException() {
            super("Request timed out");
        }
    }
}
