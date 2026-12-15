// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class SourceCodePropertiesTest {

    // Tests run from the classes folder, without a jar manifest: the server does not know its version.
    @ParameterizedTest
    @CsvSource(nullValues = "NULL", value = {
            "https://github.com/hagnox/kanop/tree/{version}, https://github.com/hagnox/kanop/tree/main",
            "'  https://git.example.org/kanop/-/tree/{version}/  ', https://git.example.org/kanop/-/tree/main",
            "https://git.example.org/kanop.tar.gz, https://git.example.org/kanop.tar.gz",
            "'', https://github.com/hagnox/kanop/tree/main",
            "NULL, https://github.com/hagnox/kanop/tree/main",
            "javascript:alert(1), https://github.com/hagnox/kanop/tree/main",
    })
    void keepsHttpAddressesAndFallsBackToThePublicRepository(String configured, String expected) {
        assertThat(new SourceCodeProperties(configured).url()).isEqualTo(expected);
    }

    @ParameterizedTest
    @CsvSource(nullValues = "NULL", value = {
            "0.17.0, v0.17.0",
            "1.0.0-rc.1, v1.0.0-rc.1",
            "0.18.0-SNAPSHOT, main",
            "NULL, main",
            "'', main",
            "dev, main",
    })
    void sourceIsTheReleaseTagOfTheServer(String implementationVersion, String expected) {
        assertThat(SourceCodeProperties.sourceRef(implementationVersion)).isEqualTo(expected);
    }
}
