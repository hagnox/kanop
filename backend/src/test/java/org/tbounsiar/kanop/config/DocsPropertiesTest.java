// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class DocsPropertiesTest {

    @ParameterizedTest
    @CsvSource(nullValues = "NULL", value = {
            "https://docs.example.org/kanop, https://docs.example.org/kanop",
            "'  https://docs.example.org/kanop//  ', https://docs.example.org/kanop",
            "HTTP://intranet/kanop/, HTTP://intranet/kanop",
            "'', NULL",
            "NULL, NULL",
            "javascript:alert(1), NULL",
            "//docs.example.org, NULL",
    })
    void keepsOnlyHttpAddressesWithoutTrailingSlash(String configured, String expected) {
        assertThat(new DocsProperties(configured, null).url()).isEqualTo(expected);
    }

    // Tests run from the classes folder, without a jar manifest: the server does not know its version.
    @ParameterizedTest
    @CsvSource(nullValues = "NULL", value = {
            "https://kanop.hagnox.co/{version}, https://kanop.hagnox.co/next",
            "https://kanop.hagnox.co/{version}/, https://kanop.hagnox.co/next",
            "{version}, NULL",
    })
    void replacesTheVersionPlaceholder(String configured, String expected) {
        assertThat(new DocsProperties(configured, null).url()).isEqualTo(expected);
    }

    @ParameterizedTest
    @CsvSource(nullValues = "NULL", value = {
            "0.17.0, 0.17",
            "0.18.2, 0.18",
            "1.0.0-rc.1, 1.0",
            "12.345.6, 12.345",
            "NULL, next",
            "'', next",
            "dev, next",
    })
    void documentationVersionIsTheMinorOfTheServer(String implementationVersion, String expected) {
        assertThat(DocsProperties.docsVersion(implementationVersion)).isEqualTo(expected);
    }
}
