// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.context.support.ResourceBundleMessageSource;
import org.tbounsiar.kanop.api.dto.RetrospectiveActionDto;
import org.tbounsiar.kanop.api.model.RetrospectiveActionKind;
import org.tbounsiar.kanop.api.model.RetrospectiveBoardState;
import org.tbounsiar.kanop.api.model.RetrospectiveTemplate;
import org.tbounsiar.kanop.api.service.RetrospectiveAssembler.CardData;
import org.tbounsiar.kanop.api.service.RetrospectiveAssembler.Snapshot;

class RetrospectiveSummaryTest {

    private static final String SMILE = "😀";

    private final RetrospectiveSummary summary = new RetrospectiveSummary(messages());

    @Test
    void oneLineDropsControlFormatAndSeparatorCharacters() {
        assertThat(RetrospectiveSummary.oneLine("Hidden line Rever‮sed Null\u0000char\nnext", 100))
                .doesNotContain(" ").doesNotContain("‮").doesNotContain("\u0000").doesNotContain("\n")
                .startsWith("Hidden line");
    }

    @Test
    void oneLineNeverSplitsASurrogatePair() {
        for (int max = 2; max < 12; max++) {
            String cut = RetrospectiveSummary.oneLine(SMILE.repeat(10), max);
            assertThat(cut.length()).isLessThanOrEqualTo(max);
            assertThat(wellFormed(cut)).as(cut).isTrue();
        }
    }

    @Test
    void aLongExistingTextKeepsTheTextAndTheActionsAndShortensTheCards() {
        String existing = "x".repeat(9_600);
        String text = summary.append(existing, board("c".repeat(1_000), "Cache the build"), "KAN", "en");

        assertThat(text).startsWith(existing).contains("- Task KAN-T7 Cache the build").contains("…");
        assertThat(text.length()).isLessThanOrEqualTo(RetrospectiveSummary.MAX_LENGTH);
    }

    @Test
    void cardLinesAreLeftOutWhenNothingElseFits() {
        String existing = "x".repeat(9_875);
        String text = summary.append(existing, board("card", "Cache the build"), "KAN", "en");

        assertThat(text).startsWith(existing).contains("Cache the build").doesNotContain("- card");
        assertThat(text.length()).isLessThanOrEqualTo(RetrospectiveSummary.MAX_LENGTH);
    }

    @Test
    void aFullExistingTextIsKeptAndTheSummaryCutOnACharacterBoundary() {
        String existing = "x".repeat(9_990) + SMILE.repeat(5);
        String text = summary.append(existing, board("card", "Cache the build"), "KAN", "en");

        assertThat(text.length()).isLessThanOrEqualTo(RetrospectiveSummary.MAX_LENGTH);
        assertThat(text).startsWith("x".repeat(9_990)).endsWith("…");
        assertThat(wellFormed(text)).isTrue();
    }

    // No lone surrogate: what a cut in the middle of an emoji would leave.
    private static boolean wellFormed(String text) {
        for (int index = 0; index < text.length(); index++) {
            char current = text.charAt(index);
            if (Character.isHighSurrogate(current)) {
                if (index + 1 >= text.length() || !Character.isLowSurrogate(text.charAt(index + 1))) {
                    return false;
                }
                index++;
            } else if (Character.isLowSurrogate(current)) {
                return false;
            }
        }
        return true;
    }

    private static Snapshot board(String cardText, String actionName) {
        RetrospectiveActionDto action = new RetrospectiveActionDto(RetrospectiveActionKind.TASK, 3L, 7, actionName, 9L);
        List<CardData> cards = List.of(
                new CardData(1L, "keep", cardText, false, 2L, Set.of(2L, 3L), null),
                new CardData(2L, "improve", "Slow CI", false, 2L, Set.of(), action));
        return new Snapshot(1L, 1L, 1L, RetrospectiveTemplate.KEEP_IMPROVE_IDEAS, RetrospectiveBoardState.OPEN, null,
                Instant.EPOCH, null, null, cards);
    }

    private static ResourceBundleMessageSource messages() {
        ResourceBundleMessageSource source = new ResourceBundleMessageSource();
        source.setBasename("messages");
        source.setDefaultEncoding("UTF-8");
        source.setFallbackToSystemLocale(false);
        return source;
    }
}
