// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.endpoint;

import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.common.net.ClientAddress;
import org.tbounsiar.kanop.config.security.Signatures;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.bridge.SecretValues;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition.BearerSecretAuth;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition.HmacAuth;

// Verifies hmac and bearer-secret calls. Every failure gives the same 401 so a caller cannot tell
// a wrong signature from a stale timestamp; the reason is logged without any secret or signature.
@Slf4j
@Component
@ConditionalOnScripting
@RequiredArgsConstructor
class EndpointSignatures {

    private static final int MAX_REMEMBERED = 50_000;

    private final Clock clock;
    private final EndpointDeliveries deliveries;
    // Verified MACs seen within their tolerance window: the same signed request is accepted once,
    // whatever the encoding variant of its header (hex case, base64 padding).
    private final Map<String, Long> seen = new ConcurrentHashMap<>();

    // path is the routed path, from /api/v1/ext/ on.
    void verifyHmac(String endpoint, HmacAuth auth, HttpServletRequest request, String path, byte[] body) {
        String signature = request.getHeader(auth.header());
        if (signature == null || !signature.startsWith(auth.prefix())) {
            throw denied(endpoint, "missing signature");
        }
        if (auth.github()) {
            verifyGithub(endpoint, auth, signature, body);
            return;
        }
        String timestamp = request.getHeader(auth.timestampHeader());
        if (!fresh(timestamp, auth.toleranceSeconds())) {
            throw denied(endpoint, "missing or stale timestamp");
        }
        byte[] expected = mac(endpoint, auth, signedContent(timestamp, request.getMethod(), path,
                request.getQueryString(), body));
        String encoded = signature.substring(auth.prefix().length());
        byte[] received = auth.base64() ? Signatures.decodeBase64(encoded) : Signatures.decodeHex(encoded);
        if (!Signatures.matches(expected, received)) {
            throw denied(endpoint, "bad signature");
        }
        if (!firstUse(endpoint, HexFormat.of().formatHex(expected), auth.toleranceSeconds())) {
            throw denied(endpoint, "replayed request");
        }
    }

    // "<timestamp>\n<METHOD>\n<path>\n<query>\n" followed by the raw body. The query string is taken
    // exactly as sent, without "?", so the signed bytes are the ones the script's query is parsed from:
    // re-encoding it here could map two different queries to one signature.
    private static byte[] signedContent(String timestamp, String method, String path, String query, byte[] body) {
        byte[] head = (timestamp + "\n" + method + "\n" + path + "\n" + (query == null ? "" : query) + "\n")
                .getBytes(StandardCharsets.UTF_8);
        byte[] signed = new byte[head.length + body.length];
        System.arraycopy(head, 0, signed, 0, head.length);
        System.arraycopy(body, 0, signed, head.length, body.length);
        return signed;
    }

    // GitHub signs the raw body only; the caller refuses a query string, and the endpoint has no path variables.
    private void verifyGithub(String endpoint, HmacAuth auth, String signature, byte[] body) {
        byte[] expected = mac(endpoint, auth, body);
        if (!Signatures.matches(expected, Signatures.decodeHex(signature.substring(auth.prefix().length())))) {
            throw denied(endpoint, "bad signature");
        }
        if (!deliveries.firstUse(endpoint, expected)) {
            throw denied(endpoint, "replayed delivery");
        }
    }

    void verifyBearer(String endpoint, BearerSecretAuth auth, HttpServletRequest request) {
        if (!auth.allowedIps().isEmpty() && !auth.allowedIps().contains(ClientAddress.of(request))) {
            throw denied(endpoint, "address not allowed");
        }
        String header = request.getHeader("Authorization");
        String secret = SecretValues.endpointSecret(auth.secret());
        if (header == null || secret == null || !header.regionMatches(true, 0, "Bearer ", 0, 7)) {
            throw denied(endpoint, "missing bearer secret");
        }
        if (!Signatures.secretMatches(secret, header.substring(7).trim())) {
            throw denied(endpoint, "bad bearer secret");
        }
    }

    void clear() {
        seen.clear();
    }

    private byte[] mac(String endpoint, HmacAuth auth, byte[] signed) {
        String secret = SecretValues.endpointSecret(auth.secret());
        if (secret == null) {
            throw denied(endpoint, "secret not set");
        }
        try {
            return Signatures.hmac(auth.algorithm(), secret.getBytes(StandardCharsets.UTF_8), signed);
        } catch (IllegalStateException exception) {
            throw denied(endpoint, "signature algorithm unavailable");
        }
    }

    private boolean fresh(String timestamp, long tolerance) {
        if (timestamp == null || !timestamp.matches("[0-9]{1,12}")) {
            return false;
        }
        long age = clock.instant().getEpochSecond() - Long.parseLong(timestamp);
        return Math.abs(age) <= tolerance;
    }

    private boolean firstUse(String endpoint, String mac, long tolerance) {
        long now = clock.millis();
        if (seen.size() >= MAX_REMEMBERED) {
            seen.values().removeIf(expiry -> expiry < now);
            if (seen.size() >= MAX_REMEMBERED) {
                log.warn("Endpoint {} call refused: replay cache full", endpoint);
                throw new ApiRuntimeException(HttpStatus.SERVICE_UNAVAILABLE, Code.TEMPORARILY_UNAVAILABLE,
                        "Too many signed requests, retry later");
            }
        }
        String key = endpoint + "\n" + mac;
        // Kept for twice the tolerance: a timestamp may be that far from the one of the first use.
        return seen.putIfAbsent(key, now + tolerance * 2000) == null || replaceIfExpired(key, now, tolerance);
    }

    private boolean replaceIfExpired(String key, long now, long tolerance) {
        Long expiry = seen.get(key);
        return expiry != null && expiry < now && seen.replace(key, expiry, now + tolerance * 2000);
    }

    private static ApiRuntimeException denied(String endpoint, String reason) {
        log.warn("Endpoint {} call refused: {}", endpoint, reason);
        return new ApiRuntimeException(HttpStatus.UNAUTHORIZED, Code.UNAUTHENTICATED, "Authentication failed");
    }
}
