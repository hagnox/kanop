// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common.net;

import jakarta.servlet.http.HttpServletRequest;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.Arrays;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

// The client address used by allowedIps and the throttles: the TCP peer, or, with
// KANOP_FORWARD_HEADERS=native, the address the trusted proxies (server.tomcat.remoteip.*) report.
// Behind a proxy without that setting, every client shares the proxy's address.
public final class ClientAddress {

    private static final int IPV6_NETWORK_BYTES = 8;

    private ClientAddress() {
    }

    // Normalized so that one address has one key (::1 and 0:0:0:0:0:0:0:1); never resolved through DNS.
    public static String of(HttpServletRequest request) {
        return normalize(request.getRemoteAddr());
    }

    // The key of a counter that changing address must not escape: an IPv4 address, or the /64 network of an IPv6
    // one, since a single subscriber usually holds a whole /64.
    public static String network(String address) {
        try {
            InetAddress parsed = InetAddress.ofLiteral(address);
            if (parsed instanceof Inet6Address) {
                byte[] prefix = parsed.getAddress();
                Arrays.fill(prefix, IPV6_NETWORK_BYTES, prefix.length, (byte) 0);
                return InetAddress.getByAddress(prefix).getHostAddress() + "/64";
            }
            return parsed.getHostAddress();
        } catch (IllegalArgumentException | UnknownHostException exception) {
            return address;
        }
    }

    // The address of the request being served, null outside a web request.
    public static String current() {
        HttpServletRequest request = currentRequest();
        return request == null ? null : of(request);
    }

    // The network of the request being served, null outside a web request.
    public static String currentNetwork() {
        HttpServletRequest request = currentRequest();
        return request == null ? null : network(request.getRemoteAddr());
    }

    private static HttpServletRequest currentRequest() {
        return RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes
                ? attributes.getRequest()
                : null;
    }

    private static String normalize(String address) {
        try {
            return InetAddress.ofLiteral(address).getHostAddress();
        } catch (IllegalArgumentException exception) {
            return address;
        }
    }
}
