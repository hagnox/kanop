// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class SearchExcerptTest {

    private static final int HOSTILE_BYTES = 512 * 1024;
    // The quadratic scan took minutes on such bodies; the bound leaves room for a loaded build machine.
    private static final Duration QUADRATIC_BOUND = Duration.ofSeconds(5);

    @Test
    void markdownAndHtmlMarksAreDropped() {
        assertThat(SearchExcerpt.plain("""
                # Title

                > a **bold** and `code` <script>alert(1)</script> [link](https://x.org) ![img](a.png)
                - item | cell
                1. first
                ```mermaid
                graph
                ```
                <!-- hidden -->"""))
                .isEqualTo("Title a bold and code alert(1) link img item cell first mermaid graph");
    }

    @Test
    void aFencedBlockKeepsItsLanguageAndItsCodeWithoutTags() {
        assertThat(SearchExcerpt.plain("""
                Intro **bold**
                ~~~~java
                Map<String, Ledger> books = new HashMap<>(); // **not emphasis**
                ~~~~
                  ```html
                <script>run()</script><br/>
                ```
                [after](https://x.org)"""))
                .isEqualTo("Intro bold java Map String, Ledger books = new HashMap<>(); // **not emphasis** html"
                        + " script run() script br after");
    }

    @Test
    void aWordOnlyInACodeBlockGivesAnExcerpt() {
        assertThat(SearchExcerpt.of("Flows\n\n```mermaid\ngraph LR\n  Cart --> Pay\n```", List.of("mermaid")))
                .isEqualTo("Flows mermaid graph LR Cart --> Pay");
        assertThat(SearchExcerpt.of("Setup\n```sh\nkubectl apply -f app.yml", List.of("kubectl")))
                .isEqualTo("Setup sh kubectl apply -f app.yml");
    }

    @Test
    void comparisonsAreNotTakenForTags() {
        assertThat(SearchExcerpt.plain("a < b and c > d")).isEqualTo("a < b and c > d");
    }

    @Test
    void theExcerptStartsAtAWordAndIsMarkedWhenCut() {
        String text = "word ".repeat(30) + "Kubernètes " + "tail ".repeat(60);
        String excerpt = SearchExcerpt.of(text, List.of("kubernetes"));
        assertThat(excerpt).startsWith("…word ").contains("Kubernètes").endsWith("tail…");
        assertThat(excerpt.length()).isLessThanOrEqualTo(SearchExcerpt.LENGTH + 2);
    }

    @Test
    void theFirstWordFoundInTheTextIsTheCentre() {
        assertThat(SearchExcerpt.of("alpha beta gamma", List.of("gamma", "beta"))).isEqualTo("alpha beta gamma");
    }

    @Test
    void aWordOnlyInsideAMarkGivesNoExcerpt() {
        assertThat(SearchExcerpt.of("[theme](https://example.com)", List.of("example"))).isNull();
        assertThat(SearchExcerpt.of(null, List.of("x"))).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {"<a", "<!--", "[a](", "![a](", "[a"})
    void aHostileBodyOfUnclosedMarksIsCutInLinearTime(String mark) {
        String hostile = mark.repeat(HOSTILE_BYTES / mark.length());
        assertTimeoutPreemptively(QUADRATIC_BOUND, () -> {
            assertThat(SearchExcerpt.of(hostile + " Keycloak tail", List.of("keycloak")))
                    .startsWith("…").endsWith("Keycloak tail");
            assertThat(SearchExcerpt.of("Keycloak " + hostile, List.of("keycloak"))).startsWith("Keycloak").endsWith("…");
            assertThat(SearchExcerpt.of(hostile, List.of("keycloak"))).isNull();
        });
    }

    @Test
    void aWordOnlyInsideMarksIsLookedForInAFewWindowsOnly() {
        String body = "[x](https://keycloak.example.org) ".repeat(HOSTILE_BYTES / 34) + "Keycloak at the end";
        assertTimeoutPreemptively(QUADRATIC_BOUND,
                () -> assertThat(SearchExcerpt.of(body, List.of("keycloak"))).isNull());
        String near = "[x](https://keycloak.example.org) ".repeat(20) + "Keycloak at the end";
        assertThat(SearchExcerpt.of(near, List.of("keycloak"))).endsWith("x Keycloak at the end");
    }

    @Test
    void aWindowInsideAFencedBlockStillReadsItAsCode() {
        String body = "Intro\n```html\n" + "<p>line</p>\n".repeat(400) + "<b>zorblax</b>\n```\nAfter";
        assertThat(SearchExcerpt.of(body, List.of("zorblax"))).startsWith("…").endsWith("p line p b zorblax b After");
    }

    @Test
    void positionsHoldForLettersWhoseLowerCaseIsLonger() {
        assertThat(SearchExcerpt.of("İstanbul office", List.of("office"))).isEqualTo("İstanbul office");
    }
}
