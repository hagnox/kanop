// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class DrawioOriginTest {

    private static final String KANOP = "https://kanop.example.test/kanop";

    @ParameterizedTest
    @CsvSource(nullValues = "NULL", value = {
            "NULL, NULL",
            "'   ', NULL",
            "https://embed.diagrams.net, https://embed.diagrams.net",
            "' https://embed.diagrams.net/ ', https://embed.diagrams.net",
            "HTTPS://Drawio.Example.Test:443, https://drawio.example.test",
            "https://drawio.example.test.:8443, https://drawio.example.test:8443",
            "https://kanop.example.test:8443, https://kanop.example.test:8443",
            "http://localhost:8085, http://localhost:8085",
            "http://drawio.localhost, http://drawio.localhost",
    })
    void keepsTheOriginOfAnEditorKanopCanFrame(String configured, String origin) {
        assertThat(DrawioOrigin.parse(configured, KANOP)).isEqualTo(origin);
    }

    @ParameterizedTest
    @CsvSource({
            "http://drawio.example.test, http:// is accepted only on localhost",
            "ftp://drawio.example.test, must be an https:// URL",
            "embed.diagrams.net, must be an https:// URL",
            "https://embed.diagrams.net/drawio, must be an origin without path",
            "https://embed.diagrams.net/?embed=1, without query or fragment",
            "https://embed.diagrams.net#top, without query or fragment",
            "https://user:secret@embed.diagrams.net, must not hold a user name or password",
            "http://127.0.0.1:8085, an IPv4 address",
            "'http://[::1]:8085', an IPv6 address",
            "https://drawio_example.test, must name a host",
            "https://kanop.example.test, must not be Kanop's own origin",
            "HTTPS://KANOP.example.test:443/, must not be Kanop's own origin",
            "https://embed diagrams.net, is not a valid URL",
    })
    void refusesAnythingElseAtStartup(String configured, String reason) {
        assertThatIllegalStateException().isThrownBy(() -> DrawioOrigin.parse(configured, KANOP))
                .withMessageStartingWith("kanop.docs.drawio.url (KANOP_DOCS_DRAWIO_URL) ")
                .withMessageContaining(reason)
                .withMessageNotContaining("secret");
    }
}
