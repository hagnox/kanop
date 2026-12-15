// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.bridge;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.SocketTimeoutException;
import java.net.URI;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.common.net.PinnedHttp;
import org.tbounsiar.kanop.common.net.RemoteFetchException;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;

// Redirects are never followed (they are handed to the script: one could lead outside the allowlist), and
// the timeout covers the whole exchange: a server dripping bytes cannot hold the script (the script
// watchdog cannot interrupt a host call).
@Component
@ConditionalOnScripting
public class PinnedScriptHttpTransport implements ScriptHttpTransport {

    private final PinnedHttp http;

    public PinnedScriptHttpTransport(PinnedHttp http) {
        this.http = http;
    }

    @Override
    public Response send(Request request, int maxBytes) throws IOException {
        URI uri = request.uri();
        int port = uri.getPort() != -1 ? uri.getPort() : "https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80;
        try {
            PinnedHttp.Response response = http.send(new InetSocketAddress(request.address(), port),
                    new PinnedHttp.Request(request.method(), uri, request.headers(), request.body()), maxBytes,
                    request.timeout());
            return new Response(response.status(), response.headers(), response.body());
        } catch (SocketTimeoutException exception) {
            throw new HttpTimeoutException();
        } catch (RemoteFetchException exception) {
            if (exception.getReason() == RemoteFetchException.Reason.TOO_LARGE) {
                throw new ResponseTooLargeException();
            }
            throw new IOException(exception.getReason().name());
        }
    }
}
