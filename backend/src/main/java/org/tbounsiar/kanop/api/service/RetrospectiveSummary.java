// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.context.MessageSource;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.References;
import org.tbounsiar.kanop.api.dto.RetrospectiveActionDto;
import org.tbounsiar.kanop.api.model.RetrospectiveActionKind;
import org.tbounsiar.kanop.api.model.RetrospectiveCard;
import org.tbounsiar.kanop.api.service.RetrospectiveAssembler.CardData;
import org.tbounsiar.kanop.api.service.RetrospectiveAssembler.Snapshot;
import org.tbounsiar.kanop.scripting.ScriptText;

/**
 * The text a closed board adds to the sprint retrospective: the most voted cards of each column, then the
 * actions, in the language of the user who closes it. Plain text, no author.
 */
@Component
@RequiredArgsConstructor
public class RetrospectiveSummary {

    static final int TOP_CARDS = 3;
    private static final int NAME_LENGTH = 100;
    // The sprint retrospective's own limit (SprintRequest).
    static final int MAX_LENGTH = 10_000;

    private static final Pattern SPACES = Pattern.compile("\\s+");

    private final MessageSource messages;

    /**
     * The existing text followed by the summary, within the field's limit. The existing text and the actions are kept;
     * the card lines are shortened as much as needed, and left out when even one character each does not fit.
     */
    public String append(String existing, Snapshot board, String projectKey, String language) {
        String prefix = existing == null || existing.isBlank() ? "" : existing.stripTrailing() + "\n\n";
        int low = 1;
        int high = RetrospectiveCard.MAX_TEXT_LENGTH;
        String best = null;
        while (low <= high) {
            int cap = (low + high) >>> 1;
            String candidate = prefix + text(board, projectKey, language, cap);
            if (candidate.length() <= MAX_LENGTH) {
                best = candidate;
                low = cap + 1;
            } else {
                high = cap - 1;
            }
        }
        if (best == null) {
            best = prefix + text(board, projectKey, language, 0);
        }
        return best.length() <= MAX_LENGTH ? best : cut(best, MAX_LENGTH);
    }

    // cap: longest card text kept, 0 leaves the card lines out.
    private String text(Snapshot board, String projectKey, String language, int cap) {
        Locale locale = Locale.forLanguageTag(language == null ? "en" : language);
        StringBuilder text = new StringBuilder(message("retrospective.summary.title", locale,
                board.template().columns().stream()
                        .map(column -> message("retrospective.column." + column, locale))
                        .reduce((first, second) -> first + " / " + second).orElse("")));
        for (String column : board.template().columns()) {
            text.append("\n\n").append(message("retrospective.column." + column, locale));
            List<CardData> top = board.cards().stream().filter(card -> card.column().equals(column))
                    .sorted(Comparator.comparingInt(CardData::votes).reversed().thenComparing(CardData::id))
                    .limit(TOP_CARDS).toList();
            if (top.isEmpty()) {
                text.append("\n- ").append(message("retrospective.summary.noCard", locale));
            }
            if (cap > 0) {
                top.forEach(card -> text.append("\n- ").append(oneLine(card.text(), cap))
                        .append(message("retrospective.summary.votes", locale, card.votes())));
            }
        }
        List<RetrospectiveActionDto> actions = board.cards().stream().map(CardData::action)
                .filter(action -> action != null).toList();
        if (!actions.isEmpty()) {
            text.append("\n\n").append(message("retrospective.summary.actions", locale));
            actions.forEach(action -> text.append("\n- ").append(action.kind() == RetrospectiveActionKind.TASK
                    ? message("retrospective.summary.task", locale, References.task(projectKey, action.uid()), oneLine(action.name(), NAME_LENGTH))
                    : message("retrospective.summary.story", locale, projectKey + "-" + action.uid(),
                    oneLine(action.name(), NAME_LENGTH))));
        }
        return text.toString();
    }

    private String message(String key, Locale locale, Object... arguments) {
        return messages.getMessage(key, arguments, locale);
    }

    /** On one line without control, format or separator characters, cut on a character boundary. */
    static String oneLine(String text, int max) {
        return ScriptText.clean(SPACES.matcher(text).replaceAll(" "), max);
    }

    // Last resort, when the existing text alone nearly fills the field: never splits a surrogate pair.
    private static String cut(String text, int max) {
        int end = max - 1;
        if (Character.isHighSurrogate(text.charAt(end - 1))) {
            end--;
        }
        return text.substring(0, end) + "…";
    }
}
