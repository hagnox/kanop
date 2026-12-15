// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoField;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import org.tbounsiar.kanop.api.model.Tags;

/** The text forms of values in an iceScrum export; a value that cannot be read is null. */
final class IceScrumValues {

    // Long enough for any number iceScrum writes. An exponent is refused: "1e999999999" would make BigDecimal build a
    // billion digits.
    private static final int MAX_NUMBER_LENGTH = 32;
    private static final BigDecimal MIN_INT = BigDecimal.valueOf(Integer.MIN_VALUE);
    private static final BigDecimal MAX_INT = BigDecimal.valueOf(Integer.MAX_VALUE);
    // Kanop takes dates from 1900 to 9999. The zone of the project moves a date by up to a day, so a year at either
    // end could still fall outside once converted: those are refused too.
    private static final int FIRST_YEAR = 1901;
    private static final int LAST_YEAR = 9998;
    private static final DateTimeFormatter TIMESTAMP = new DateTimeFormatterBuilder()
            .appendPattern("yyyy-MM-dd HH:mm:ss")
            .optionalStart().appendFraction(ChronoField.NANO_OF_SECOND, 1, 9, true).optionalEnd()
            .toFormatter(Locale.ROOT);
    private static final DateTimeFormatter DATE_TO_STRING =
            DateTimeFormatter.ofPattern("EEE MMM d HH:mm:ss zzz yyyy", Locale.ENGLISH);

    private IceScrumValues() {
    }

    /** The text cut to {@code max} characters for a message, so a crafted value never comes back whole. */
    static String shortened(String text, int max) {
        return text.length() > max ? text.substring(0, max) + "..." : text;
    }

    /** Trimmed text, null when empty. */
    static String text(Map<String, String> fields, String name) {
        return text(fields.get(name));
    }

    static String text(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.strip();
        return trimmed.isEmpty() ? null : trimmed;
    }

    static String join(String... parts) {
        String joined = String.join("\n\n", Arrays.stream(parts).filter(Objects::nonNull).toList());
        return joined.isEmpty() ? null : joined;
    }

    static BigDecimal decimal(String value) {
        String text = text(value);
        if (text == null || text.length() > MAX_NUMBER_LENGTH || text.indexOf('e') >= 0 || text.indexOf('E') >= 0) {
            return null;
        }
        try {
            return new BigDecimal(text);
        } catch (NumberFormatException exception) {
            return null;
        }
    }

    /** A decimal rounded to {@code scale} places, without trailing zeros. */
    static BigDecimal decimal(String value, int scale) {
        BigDecimal number = decimal(value);
        if (number == null) {
            return null;
        }
        BigDecimal rounded = number.setScale(scale, RoundingMode.HALF_UP).stripTrailingZeros();
        return rounded.scale() < 0 ? rounded.setScale(0) : rounded;
    }

    /** An integer; iceScrum writes some as doubles ("5.0"). */
    static Integer integer(String value) {
        BigDecimal number = decimal(value);
        if (number == null || number.compareTo(MIN_INT) < 0 || number.compareTo(MAX_INT) > 0) {
            return null;
        }
        return number.intValue();
    }

    static int integerOr(String value, int fallback) {
        Integer number = integer(value);
        return number == null ? fallback : number;
    }

    static Long number(String value) {
        Integer number = integer(value);
        return number == null ? null : number.longValue();
    }

    static boolean bool(Map<String, String> fields, String name) {
        return "true".equalsIgnoreCase(text(fields, name));
    }

    /** Tags as iceScrum writes them: {@code [a, b]}. */
    static List<String> tags(Map<String, String> fields) {
        String value = text(fields, "tags");
        if (value == null) {
            return List.of();
        }
        String inner = value.startsWith("[") && value.endsWith("]") ? value.substring(1, value.length() - 1) : value;
        // One more piece than Kanop keeps, so the cut is still reported; a huge tag list is never split whole.
        return Arrays.stream(inner.split(",", Tags.MAX_COUNT + 2)).limit(Tags.MAX_COUNT + 1L).map(String::strip)
                .filter(tag -> !tag.isEmpty()).distinct().toList();
    }

    /**
     * {@code java.sql.Timestamp.toString()}, or {@code Date.toString()} in older files; no zone in either. A year
     * outside 1901..9998 reads as no date.
     */
    static LocalDateTime dateTime(String value) {
        LocalDateTime parsed = parse(text(value));
        return parsed == null || parsed.getYear() < FIRST_YEAR || parsed.getYear() > LAST_YEAR ? null : parsed;
    }

    private static LocalDateTime parse(String text) {
        if (text == null) {
            return null;
        }
        try {
            return LocalDateTime.parse(text, TIMESTAMP);
        } catch (DateTimeParseException exception) {
            try {
                return LocalDateTime.parse(text, DATE_TO_STRING);
            } catch (DateTimeParseException notDate) {
                return null;
            }
        }
    }
}
