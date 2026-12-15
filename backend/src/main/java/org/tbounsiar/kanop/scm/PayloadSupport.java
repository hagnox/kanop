// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Arrays;
import java.util.Locale;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.web.util.UriUtils;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScmCiStatus;
import org.tbounsiar.kanop.api.model.ScmDelivery;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Reading helpers for webhook payloads: every field is optional and checked before use. */
public final class PayloadSupport {

    /** Commits kept per push; forges already cap theirs (GitLab 20, GitHub 2048). */
    static final int MAX_COMMITS = 250;
    private static final int MAX_MESSAGE = 4000;
    private static final String HEADS = "refs/heads/";
    private static final Pattern SHA = Pattern.compile("[0-9a-fA-F]{7,64}");
    private static final String TAGS = "refs/tags/";
    private static final DateTimeFormatter LEGACY_GITLAB = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss z",
            Locale.ROOT);

    private PayloadSupport() {
    }

    static JsonNode parse(JsonMapper mapper, byte[] body) {
        try {
            JsonNode root = mapper.readTree(body);
            if (root == null || !root.isObject()) {
                throw invalid("The body must be a JSON object");
            }
            return root;
        } catch (JacksonException exception) {
            throw invalid("The body must be JSON");
        }
    }

    static String deliveryId(String value) {
        if (value == null || value.length() > ScmDelivery.MAX_DELIVERY_ID_LENGTH) {
            throw invalid("Missing or invalid delivery id");
        }
        return value;
    }

    static String text(JsonNode node, String field) {
        JsonNode value = node.path(field);
        if (value.isString()) {
            String text = value.stringValue();
            return text.isBlank() ? null : text;
        }
        return value.isNumber() ? value.asString() : null;
    }

    static String message(JsonNode node, String field) {
        String text = text(node, field);
        return text == null || text.length() <= MAX_MESSAGE ? text : text.substring(0, MAX_MESSAGE);
    }

    // Links are shown as anchors: anything but an http(s) URL is dropped.
    static String url(String value) {
        if (value == null) {
            return null;
        }
        String lower = value.toLowerCase(Locale.ROOT);
        return lower.startsWith("https://") || lower.startsWith("http://") ? value : null;
    }

    // A commit id as hex (lower case), else null: it is matched against stored keys and put in URLs.
    public static String sha(String value) {
        return value != null && SHA.matcher(value).matches() ? value.toLowerCase(Locale.ROOT) : null;
    }

    /** Name of a CI source, control characters (NUL included) dropped, cut to its column. */
    static String source(String kind, String name) {
        String source = kind + ":" + name.replaceAll("\\p{Cc}", "");
        return source.length() <= ScmCiStatus.MAX_SOURCE_LENGTH ? source
                : source.substring(0, ScmCiStatus.MAX_SOURCE_LENGTH);
    }

    static String join(String base, String suffix) {
        return base == null ? null : url(base.replaceAll("/+$", "") + suffix);
    }

    /** A branch, tag or repository path in a URL: each segment encoded, the slashes kept. */
    static String segments(String name) {
        return Arrays.stream(name.split("/")).map(segment -> UriUtils.encodePathSegment(segment, StandardCharsets.UTF_8))
                .collect(Collectors.joining("/"));
    }

    static String branch(String ref) {
        return ref != null && ref.startsWith(HEADS) ? ref.substring(HEADS.length()) : null;
    }

    static String tag(String ref) {
        return ref != null && ref.startsWith(TAGS) ? ref.substring(TAGS.length()) : null;
    }

    static boolean zeroSha(String sha) {
        return sha != null && sha.chars().allMatch(c -> c == '0');
    }

    static Instant instant(String value) {
        if (value == null) {
            return null;
        }
        try {
            return OffsetDateTime.parse(value).toInstant();
        } catch (DateTimeParseException ignored) {
            // GitLab still sends "2013-12-03 17:23:34 UTC" in some hooks.
        }
        try {
            return ZonedDateTime.parse(value, LEGACY_GITLAB).toInstant();
        } catch (DateTimeParseException ignored) {
            return null;
        }
    }

    static ApiRuntimeException invalid(String message) {
        return new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_REQUEST, message);
    }
}
