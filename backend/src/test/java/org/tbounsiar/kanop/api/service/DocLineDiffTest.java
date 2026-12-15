// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.tbounsiar.kanop.api.dto.DocDiffLineDto;
import org.tbounsiar.kanop.api.dto.DocDiffLineDto.Kind;

class DocLineDiffTest {

    @Test
    void aChangedLineIsRemovedThenAddedWithTheLineNumbersOfEachSide() {
        List<DocDiffLineDto> lines = DocLineDiff.compare("a\nb\nc", "a\nB\nc\nd");

        assertThat(lines).containsExactly(
                new DocDiffLineDto(Kind.SAME, 1, 1, "a", null),
                new DocDiffLineDto(Kind.REMOVED, 2, null, "b", null),
                new DocDiffLineDto(Kind.ADDED, null, 2, "B", null),
                new DocDiffLineDto(Kind.SAME, 3, 3, "c", null),
                new DocDiffLineDto(Kind.ADDED, null, 4, "d", null));
    }

    @Test
    void windowsLineEndsAndAFinalNewLineMakeNoDifference() {
        assertThat(DocLineDiff.compare("a\r\nb\r\n", "a\nb")).extracting(DocDiffLineDto::kind)
                .containsExactly(Kind.SAME, Kind.SAME);
    }

    @Test
    void anEmptyBodyHasNoLines() {
        assertThat(DocLineDiff.compare("", "")).isEmpty();
        assertThat(DocLineDiff.compare("", "x")).containsExactly(new DocDiffLineDto(Kind.ADDED, null, 1, "x", null));
    }

    @Test
    void longUnchangedRunsAreFoldedKeepingThreeLinesNextToEachChange() {
        String before = numbered(1, 20);
        String after = before.replace("line 10\n", "line ten\n");

        List<DocDiffLineDto> lines = DocLineDiff.compare(before, after);

        assertThat(lines).extracting(DocDiffLineDto::kind).containsExactly(
                Kind.SKIPPED, Kind.SAME, Kind.SAME, Kind.SAME, Kind.REMOVED, Kind.ADDED,
                Kind.SAME, Kind.SAME, Kind.SAME, Kind.SKIPPED);
        assertThat(lines.getFirst()).isEqualTo(new DocDiffLineDto(Kind.SKIPPED, null, null, "", 6));
        assertThat(lines.get(1).oldNumber()).isEqualTo(7);
        assertThat(lines.getLast().count()).isEqualTo(7);
    }

    @Test
    void shortRunsAndFoldsThatWouldHideASingleLineStayVisible() {
        String before = "x\n" + numbered(1, 7) + "y";
        String after = "X\n" + numbered(1, 7) + "Y";

        assertThat(DocLineDiff.compare(before, after)).extracting(DocDiffLineDto::kind)
                .doesNotContain(Kind.SKIPPED).hasSize(11);
        assertThat(DocLineDiff.compare(numbered(1, 6), numbered(1, 6))).hasSize(6);
    }

    @Test
    void identicalBodiesFoldIntoOneLine() {
        assertThat(DocLineDiff.compare(numbered(1, 30), numbered(1, 30)))
                .containsExactly(new DocDiffLineDto(Kind.SKIPPED, null, null, "", 30));
    }

    @Test
    void aDifferingMiddleAboveTheLimitIsReportedAsReplacedAfterTheCommonStartAndEnd() {
        int count = DocLineDiff.MAX_COMPARED_LINES / 2 + 1;
        String before = "start\n" + numbered(1, count) + "end";
        String after = "start\n" + numbered(1, count).replace("line", "row") + "end";

        List<DocDiffLineDto> lines = DocLineDiff.lines(before, after);

        assertThat(lines).hasSize(2 * count + 2);
        assertThat(lines.get(1)).isEqualTo(new DocDiffLineDto(Kind.REMOVED, 2, null, "line 1", null));
        assertThat(lines.get(count + 1)).isEqualTo(new DocDiffLineDto(Kind.ADDED, null, 2, "row 1", null));
        assertThat(lines.getLast()).isEqualTo(new DocDiffLineDto(Kind.SAME, count + 2, count + 2, "end", null));
    }

    @Test
    void theUnifiedTextMarksEachLineAndTheFoldedRuns() {
        String text = DocLineDiff.unified("KAN-D1 version 1", "KAN-D1 version 2",
                DocLineDiff.compare(numbered(1, 10), numbered(1, 10).replace("line 10", "end")));

        assertThat(text).isEqualTo("""
                --- KAN-D1 version 1
                +++ KAN-D1 version 2
                @@ 6 unchanged lines @@
                 line 7
                 line 8
                 line 9
                -line 10
                +end
                """);
    }

    @Test
    void aDiffLongerThanTheLimitEndsWithOneLineCountingWhatIsLeftOut() {
        int count = 20_000;
        String before = numbered(1, count) + "same\n".repeat(20);
        String after = numbered(1, count).replace("line", "row") + "same\n".repeat(20);

        List<DocDiffLineDto> lines = DocLineDiff.compare(before, after);

        assertThat(lines).hasSize(DocLineDiff.MAX_RETURNED_LINES + 1);
        assertThat(lines.getFirst()).isEqualTo(new DocDiffLineDto(Kind.REMOVED, 1, null, "line 1", null));
        // 40,000 changed lines, then 3 lines of context and a fold of 17: the first 5,000 are kept.
        assertThat(lines.getLast()).isEqualTo(new DocDiffLineDto(Kind.OMITTED, null, null, "",
                2 * count - DocLineDiff.MAX_RETURNED_LINES + 20));
        assertThat(DocLineDiff.unified("a", "b", lines))
                .endsWith("\n-line 5000\n@@ 35020 more lines not shown @@\n");
    }

    @Test
    void aDiffAtTheLimitIsNotCut() {
        List<DocDiffLineDto> lines = DocLineDiff.compare("", numbered(1, DocLineDiff.MAX_RETURNED_LINES));

        assertThat(lines).hasSize(DocLineDiff.MAX_RETURNED_LINES).extracting(DocDiffLineDto::kind)
                .containsOnly(Kind.ADDED);
    }

    private static String numbered(int first, int last) {
        return IntStream.rangeClosed(first, last).mapToObj(index -> "line " + index + "\n")
                .collect(Collectors.joining());
    }
}
