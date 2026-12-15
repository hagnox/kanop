// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common.net;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.util.Arrays;

// Outbound calls may only reach the public internet unless a host is declared internal: no loopback,
// private network, link-local (cloud metadata), CGNAT, documentation or reserved range. IPv6 is
// accepted only in the global unicast block 2000::/3, which leaves out every translation and mapping
// prefix (::ffff:0:0/96, SIIT ::ffff:0:0:0/96, NAT64 64:ff9b::/96 and 64:ff9b:1::/48, ULA, link-local).
public final class PublicAddresses {

    private PublicAddresses() {
    }

    public static boolean isPublic(InetAddress address) {
        if (address.isAnyLocalAddress() || address.isLoopbackAddress() || address.isLinkLocalAddress()
                || address.isSiteLocalAddress() || address.isMulticastAddress()) {
            return false;
        }
        byte[] bytes = address.getAddress();
        return address instanceof Inet4Address ? isPublicV4(bytes) : isPublicV6(bytes);
    }

    // The networks an operator runs its own services on: loopback, RFC 1918, CGNAT and IPv6 ULA. Never
    // link-local, so a host declared internal still cannot reach a cloud metadata service.
    public static boolean isInternal(InetAddress address) {
        if (address.isLoopbackAddress() || address.isSiteLocalAddress()) {
            return true;
        }
        byte[] ip = address.getAddress();
        if (address instanceof Inet4Address) {
            return (ip[0] & 0xFF) == 100 && (ip[1] & 0xC0) == 0x40;
        }
        return (ip[0] & 0xFE) == 0xFC;
    }

    private static boolean isPublicV4(byte[] ip) {
        int a = ip[0] & 0xFF;
        int b = ip[1] & 0xFF;
        int c = ip[2] & 0xFF;
        return !(a == 0
                || a == 10
                || a == 127
                || (a == 100 && b >= 64 && b <= 127)
                || (a == 169 && b == 254)
                || (a == 172 && b >= 16 && b <= 31)
                || (a == 192 && b == 0 && (c == 0 || c == 2))
                || (a == 192 && b == 88 && c == 99)
                || (a == 192 && b == 168)
                || (a == 198 && (b == 18 || b == 19))
                || (a == 198 && b == 51 && c == 100)
                || (a == 203 && b == 0 && c == 113)
                || a >= 224);
    }

    private static boolean isPublicV6(byte[] ip) {
        int first = ip[0] & 0xFF;
        int second = ip[1] & 0xFF;
        if ((first & 0xE0) != 0x20) {
            return false;
        }
        // 2001::/23 holds the IETF protocol assignments (Teredo, benchmarking, ORCHID), none of them a
        // web host; 2001:db8::/32 and 3fff::/20 are documentation.
        if (first == 0x20 && second == 0x01 && (ip[2] & 0xFE) == 0x00) {
            return false;
        }
        if (first == 0x20 && second == 0x01 && (ip[2] & 0xFF) == 0x0D && (ip[3] & 0xFF) == 0xB8) {
            return false;
        }
        if (first == 0x3F && (second & 0xF0) == 0xF0) {
            return false;
        }
        if (first == 0x20 && second == 0x02) {
            return isPublicV4(Arrays.copyOfRange(ip, 2, 6));
        }
        return true;
    }
}
