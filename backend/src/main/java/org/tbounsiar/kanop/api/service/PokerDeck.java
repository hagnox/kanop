// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;
import org.tbounsiar.kanop.api.model.PlanningPokerType;

/** The cards of each planning poker scale; "?" means the voter cannot tell. Fibonacci matches the estimate field. */
public final class PokerDeck {

    public static final String UNSURE = "?";
    private static final List<String> FIBONACCI = withUnsure(
            List.of("0", "1", "2", "3", "5", "8", "13", "21", "34", "55", "89"));
    private static final List<String> INTEGER = withUnsure(
            IntStream.rangeClosed(0, 20).mapToObj(String::valueOf).toList());

    private PokerDeck() {
    }

    public static List<String> cards(PlanningPokerType scale) {
        return scale == PlanningPokerType.INTEGER ? INTEGER : FIBONACCI;
    }

    private static List<String> withUnsure(List<String> values) {
        List<String> cards = new ArrayList<>(values);
        cards.add(UNSURE);
        return List.copyOf(cards);
    }
}
