// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common;

import java.text.Normalizer;
import java.util.Locale;
import java.util.Map;

/**
 * Case and accent folding that SQL can repeat: {@code translate(lower(column), FROM, TO)} gives the same
 * text on H2 and PostgreSQL (which has no unaccent without an extension), and {@link #fold} gives it in Java.
 * The folded search columns of migration V63 hold these two strings as literals: changing them needs a new
 * migration (SearchFoldedColumnsTest fails until then).
 * Each accented Latin letter of {@link #FROM} folds to the plain lower-case letter at the same index of
 * {@link #TO}. Upper-case forms are listed too, so the result does not depend on the database's
 * {@code lower()} of non-ASCII letters. Ligatures (æ, œ, ß) would fold to two letters and stay as they are.
 */
public final class TextFold {

    public static final String FROM;
    public static final String TO;

    private static final String ACCENTED = "àáâãäåāăąçćĉċčďđèéêëēĕėęěĝğġģĥħìíîïĩīĭįĵķĺļľŀłñńņňòóôõöøōŏőŕŗřśŝşšţťŧ"
            + "ùúûüũūŭůűųŵýÿŷźżž";
    // Letters whose decomposition has no combining mark to strip.
    private static final Map<Character, Character> UNDECOMPOSED = Map.of('đ', 'd', 'ħ', 'h', 'ŀ', 'l', 'ł', 'l',
            'ø', 'o', 'ŧ', 't');

    static {
        StringBuilder from = new StringBuilder();
        StringBuilder to = new StringBuilder();
        for (char letter : ACCENTED.toCharArray()) {
            char plain = UNDECOMPOSED.containsKey(letter) ? UNDECOMPOSED.get(letter) : base(letter);
            from.append(letter);
            to.append(plain);
            char upper = Character.toUpperCase(letter);
            if (upper != letter && upper > 0x7f) {
                from.append(upper);
                to.append(plain);
            }
        }
        FROM = from.toString();
        TO = to.toString();
    }

    private TextFold() {
    }

    public static String fold(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        StringBuilder folded = new StringBuilder(lower.length());
        for (char letter : lower.toCharArray()) {
            int index = FROM.indexOf(letter);
            folded.append(index < 0 ? letter : TO.charAt(index));
        }
        return folded.toString();
    }

    /**
     * Folds letter by letter, so each index of the result is the same character of the text (fold may change
     * the length of a few letters, such as the dotted capital I): positions found in it hold in the text.
     */
    public static String foldChars(String text) {
        StringBuilder folded = new StringBuilder(text.length());
        for (char letter : text.toCharArray()) {
            char lower = Character.toLowerCase(letter);
            int index = FROM.indexOf(lower);
            folded.append(index < 0 ? lower : TO.charAt(index));
        }
        return folded.toString();
    }

    private static char base(char letter) {
        String stripped = Normalizer.normalize(String.valueOf(letter), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        if (stripped.length() != 1) {
            throw new IllegalStateException("No single base letter for " + letter);
        }
        return stripped.charAt(0);
    }
}
