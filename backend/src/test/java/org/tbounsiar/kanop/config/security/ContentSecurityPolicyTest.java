// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.tbounsiar.kanop.config.DocsProperties;
import org.tbounsiar.kanop.config.KanopProperties;

@ExtendWith(OutputCaptureExtension.class)
class ContentSecurityPolicyTest {

    private static final String ROOT_POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';"
            + " img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self';"
            + " frame-ancestors 'none'";
    private static final String FALLBACK_WARNING = "the content security policy keeps 'self'";

    private static String policy(String publicUrl, String basePath) {
        return policy(publicUrl, basePath, null);
    }

    private static String policy(String publicUrl, String basePath, String drawioUrl) {
        KanopProperties properties = new KanopProperties(null, null, publicUrl, false, basePath, null, null, null,
                null, null, null);
        DrawioOrigin drawio = new DrawioOrigin(new DocsProperties(null, new DocsProperties.Drawio(drawioUrl)),
                properties);
        return new ContentSecurityPolicy(properties, drawio).application();
    }

    @ParameterizedTest
    @CsvSource({"https://kanop.example.test, /, frame-src 'self' https://embed.diagrams.net",
            "https://kanop.example.test/kanop, /kanop, frame-src https://kanop.example.test/kanop/"
                    + " https://embed.diagrams.net"})
    void aDrawioEditorIsAllowedInFramesOnly(String publicUrl, String basePath, String frameSource) {
        String policy = policy(publicUrl, basePath, "https://embed.diagrams.net/");
        assertThat(policy).endsWith("; " + frameSource).contains("frame-ancestors 'none'")
                .startsWith(policy(publicUrl, basePath) + ";");
    }

    @ParameterizedTest
    @CsvSource({"https://kanop.example.test, /", "https://kanop.example.test/, ''", "http://localhost:8080, /",
            "http://[::1]:8080, /"})
    void atTheRootThePolicyIsUnchanged(String publicUrl, String basePath, CapturedOutput output) {
        assertThat(policy(publicUrl, basePath)).isEqualTo(ROOT_POLICY);
        assertThat(output).doesNotContain(FALLBACK_WARNING);
    }

    @ParameterizedTest
    @CsvSource({
            "https://kanop.example.test/kanop, /kanop/, https://kanop.example.test/kanop/",
            "https://kanop.example.test/kanop/, /kanop, https://kanop.example.test/kanop/",
            "http://localhost:8722/tools/kanop, /tools/kanop, http://localhost:8722/tools/kanop/",
            "HTTPS://kanop.example.test:8443/kanop, /kanop, https://kanop.example.test:8443/kanop/",
            "https://kanop.example.test./kanop, /kanop, https://kanop.example.test/kanop/"})
    void underABasePathEverySelfSourceNamesTheKanopAddress(String publicUrl, String basePath, String source,
                                                           CapturedOutput output) {
        assertThat(policy(publicUrl, basePath)).isEqualTo(ROOT_POLICY.replace("'self'", source))
                .doesNotContain("'self'")
                .contains("object-src 'none'", "frame-ancestors 'none'", "img-src " + source + " data: blob:");
        assertThat(output).doesNotContain(FALLBACK_WARNING);
    }

    @ParameterizedTest
    @CsvSource({"http://[::1]:8080/kanop, an IPv6 address", "https://10.0.0.7/kanop, an IPv4 address",
            "http://127.0.0.1:8080/kanop, an IPv4 address"})
    void anIpAddressKeepsSelfAndSaysWhyAtStartup(String publicUrl, String reason, CapturedOutput output) {
        assertThat(policy(publicUrl, "/kanop")).isEqualTo(ROOT_POLICY);
        assertThat(output).contains("Kanop is served under /kanop, but the host of kanop.public-url"
                + " (KANOP_PUBLIC_URL) is " + reason + ": " + FALLBACK_WARNING);
    }
}
