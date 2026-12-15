// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import java.time.Duration;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.tbounsiar.kanop.api.model.DocReferenceType;
import org.tbounsiar.kanop.api.service.DocReferenceExtractor.Reference;

class DocReferenceExtractorTest {

    private static List<String> texts(String markdown) {
        return DocReferenceExtractor.extract(markdown).stream().map(Reference::text).toList();
    }

    @Test
    void theFourKindsAreFoundInTheirOrderOnce() {
        List<Reference> found = DocReferenceExtractor.extract("See KAN-12, KAN-T3 and KAN-F2.\nThen KAN-D4 and KAN-12.");

        assertThat(found).containsExactly(
                new Reference("KAN", DocReferenceType.STORY, 12),
                new Reference("KAN", DocReferenceType.TASK, 3),
                new Reference("KAN", DocReferenceType.FEATURE, 2),
                new Reference("KAN", DocReferenceType.DOC_PAGE, 4));
    }

    @Test
    void aReferenceGluedToALetterOrDigitOrInLowerCaseIsNotOne() {
        assertThat(texts("XKAN-12 is KAN-12x, kan-3, KAN-123456 (KAN-7) [KAN-8](x) KAN-X1 A1-2")).containsExactly(
                "XKAN-12", "KAN-123456", "KAN-7", "KAN-8", "A1-2");
    }

    @Test
    void aKeyLongerThanTenCharactersOrWithoutALetterIsIgnored() {
        assertThat(texts("ABCDEFGHIJK-1 ABCDEFGHIJ-2 123-4")).containsExactly("ABCDEFGHIJ-2");
    }

    @Test
    void fencedCodeBlocksAreSkipped() {
        String body = """
                Before KAN-1
                ```java
                KAN-2
                ````
                After KAN-3
                  ~~~~
                KAN-4
                ~~~
                still code KAN-5
                ~~~~~
                End KAN-6
                """;

        assertThat(texts(body)).containsExactly("KAN-1", "KAN-3", "KAN-6");
    }

    @Test
    void fencesInQuotesAndListItemsAreSkipped() {
        String body = """
                > Quoted KAN-1
                > ```
                > KAN-2
                > ```
                - item KAN-3
                    ```
                    KAN-4
                    ```
                End KAN-5
                """;

        assertThat(texts(body)).containsExactly("KAN-1", "KAN-3", "KAN-5");
    }

    @Test
    void aReferenceInAUrlPathIsNotOne() {
        assertThat(texts("[KAN-1](https://example.org/browse/KAN-2) /KAN-3")).containsExactly("KAN-1");
    }

    @Test
    void anUnclosedFenceRunsToTheEnd() {
        assertThat(texts("KAN-1\n```\nKAN-2")).containsExactly("KAN-1");
    }

    @Test
    void aBacktickLineWithABacktickInItsInfoIsNotAFence() {
        assertThat(texts("``` a ` b\nKAN-1")).containsExactly("KAN-1");
    }

    @Test
    void inlineCodeSpansAreSkippedEvenOverALineBreak() {
        assertThat(texts("KAN-1 `KAN-2` ``KAN-3 ` KAN-4`` `a\nKAN-5` KAN-6")).containsExactly("KAN-1", "KAN-6");
    }

    @Test
    void anUnmatchedBacktickIsText() {
        assertThat(texts("a `` KAN-1 `KAN-2")).containsExactly("KAN-1", "KAN-2");
    }

    // Two thousand runs that close nothing, each followed by over a million runs: one forward search per run made
    // this paragraph take seconds. The bound leaves room for a loaded build machine.
    @Test
    void aParagraphFullOfBackticksIsScannedInLinearTime() {
        StringBuilder paragraph = new StringBuilder();
        for (int length = 2; length < 2000; length++) {
            paragraph.append("`".repeat(length)).append(' ');
        }
        paragraph.append("KAN-1 ");
        while (paragraph.length() < 5_000_000) {
            paragraph.append("` ");
        }
        paragraph.append("KAN-2");

        List<String> found = assertTimeoutPreemptively(Duration.ofSeconds(5), () -> texts(paragraph.toString()));

        assertThat(found).containsExactly("KAN-1", "KAN-2");
    }

    @Test
    void aCodeSpanDoesNotCrossAParagraph() {
        assertThat(texts("`KAN-1\n\nKAN-2`")).containsExactly("KAN-1", "KAN-2");
    }

    @Test
    void windowsLineEndsCloseFences() {
        assertThat(texts("```\r\nKAN-1\r\n```\r\nKAN-2")).containsExactly("KAN-2");
    }

    @Test
    void atMostTwoHundredReferencesAreKept() {
        String body = IntStream.rangeClosed(1, 250).mapToObj(uid -> "KAN-" + uid).collect(Collectors.joining(" "));

        List<String> found = texts(body);

        assertThat(found).hasSize(DocReferenceExtractor.MAX_REFERENCES).startsWith("KAN-1").endsWith("KAN-200");
    }

    @Test
    void parseReadsAWholeReferenceOnly() {
        assertThat(DocReferenceExtractor.parse("KAN-T12")).contains(new Reference("KAN", DocReferenceType.TASK, 12));
        assertThat(DocReferenceExtractor.parse("KAN-D4")).contains(new Reference("KAN", DocReferenceType.DOC_PAGE, 4));
        assertThat(DocReferenceExtractor.parse(" KAN-1")).isEmpty();
        assertThat(DocReferenceExtractor.parse("kan-1")).isEmpty();
        assertThat(DocReferenceExtractor.parse("KAN-X1")).isEmpty();
        assertThat(DocReferenceExtractor.parse(null)).isEmpty();
    }

    @Test
    void emptyBodiesHaveNoReference() {
        assertThat(DocReferenceExtractor.extract("")).isEmpty();
        assertThat(DocReferenceExtractor.extract(null)).isEmpty();
    }
}
