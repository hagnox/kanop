// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common.net;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.InetAddress;
import java.net.UnknownHostException;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class PublicAddressesTest {

    @ParameterizedTest
    @ValueSource(strings = {"93.184.215.14", "8.8.8.8", "2606:4700:4700::1111", "2a00:1450:4007:80c::200e",
            "2002:5db8:d70e::1"})
    void acceptsPublicAddresses(String address) throws UnknownHostException {
        assertThat(PublicAddresses.isPublic(InetAddress.getByName(address))).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "::ffff:0:5db8:d70e", "::ffff:0:a00:1",
            "64:ff9b::5db8:d70e", "64:ff9b:1::5db8:d70e",
            "192.88.99.1", "2002:c058:6301::1",
            "4000::1", "100::1", "::5db8:d70e", "fec0::1", "1000::1",
            "2001::1", "2001:2::1", "2001:db8::1", "3fff::1",
            "10.0.0.1", "127.0.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1"})
    void refusesAddressesOutsideThePublicInternet(String address) throws UnknownHostException {
        assertThat(PublicAddresses.isPublic(InetAddress.getByName(address))).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"127.0.0.1", "10.1.2.3", "172.16.0.9", "192.168.1.10", "100.64.0.1", "::1", "fd12::7"})
    void classifiesTheOperatorNetworksAsInternal(String address) throws UnknownHostException {
        assertThat(PublicAddresses.isInternal(InetAddress.getByName(address))).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"169.254.169.254", "fe80::1", "0.0.0.0", "::", "224.0.0.1", "192.0.2.1", "93.184.215.14"})
    void neverClassifiesLinkLocalOrReservedAddressesAsInternal(String address) throws UnknownHostException {
        assertThat(PublicAddresses.isInternal(InetAddress.getByName(address))).isFalse();
    }
}
