// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common.net;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URI;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class HostPatternTest {

    @ParameterizedTest
    @CsvSource({
            "gitlab.example.org, https://gitlab.example.org, true",
            "gitlab.example.org, https://gitlab.example.org:8443/x, true",
            "gitlab.example.org, http://gitlab.example.org, false",
            "gitlab.example.org:8443, https://gitlab.example.org:8443, true",
            "gitlab.example.org:8443, https://gitlab.example.org, false",
            "https://gitlab.example.org:443, https://GitLab.example.org, true",
            "http://gitlab.intranet, http://gitlab.intranet:8080, true",
            "http://gitlab.intranet, https://gitlab.intranet, true",
            "http://gitlab.intranet:8080, http://gitlab.intranet:8080/api, true",
            "http://gitlab.intranet:8080, http://gitlab.intranet:8081, false",
            "http://gitlab.intranet:8080, http://gitlab.intranet, false",
            "http://gitlab.intranet, ftp://gitlab.intranet, false",
            "http://gitlab.intranet, http://other.intranet, false"})
    void allowsTheSchemeHostAndPortOfTheEntry(String entry, String url, boolean allowed) {
        assertThat(HostPattern.parse(entry).allows(URI.create(url))).isEqualTo(allowed);
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "http://", "gitlab.example.org/path", "user@gitlab.example.org", "*.example.org",
            "gitlab.example.org:0", "gitlab.example.org:70000", "ftp://gitlab.example.org"})
    void refusesWhatIsNotAHostWithAnOptionalPort(String entry) {
        assertThatThrownBy(() -> HostPattern.parse(entry)).isInstanceOf(IllegalArgumentException.class);
    }
}
