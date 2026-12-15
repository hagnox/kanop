// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import jakarta.mail.internet.InternetAddress;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import java.io.UnsupportedEncodingException;
import java.net.InetAddress;
import java.net.URI;
import java.net.URISyntaxException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.util.unit.DataSize;
import org.springframework.validation.annotation.Validated;

/**
 * publicUrl is the address users and OAuth clients open (links, token issuer and audiences, webhook URLs).
 * requireHttps (profile prod) refuses a plain http publicUrl, except on a loopback address. basePath is the
 * servlet context path Kanop is served under ("/" or a path such as "/kanop"); the path of publicUrl must be
 * the same, since a proxy forwards the prefix without stripping it.
 */
@Validated
@ConfigurationProperties("kanop")
public record KanopProperties(
        @DefaultValue @Valid Auth auth,
        @DefaultValue Admin admin,
        @NotBlank(message = PUBLIC_URL + " must be set to the address users open Kanop at,"
                + " such as https://kanop.example.org")
        String publicUrl,
        boolean requireHttps,
        @DefaultValue("/") String basePath,
        @DefaultValue Reports reports,
        @DefaultValue Mail mail,
        @DefaultValue @Valid Scripting scripting,
        @DefaultValue @Valid Scm scm,
        @DefaultValue @Valid Push push,
        @DefaultValue @Valid Images images) {

    private static final String PUBLIC_URL = "kanop.public-url (KANOP_PUBLIC_URL)";
    private static final String BASE_PATH = "kanop.base-path (KANOP_BASE_PATH)";
    private static final Pattern BASE_PATH_FORM = Pattern.compile("(/[A-Za-z0-9._~-]+)*/?");
    private static final Pattern DOT_SEGMENT = Pattern.compile("(^|/)[.]{1,2}(/|$)");

    @AssertTrue(message = BASE_PATH + " must be / or a path such as /kanop: segments of letters, digits, '-', '.',"
            + " '_' or '~', each after one '/', without . or .. segments")
    public boolean isBasePathWellFormed() {
        String path = basePath == null ? "" : basePath.strip();
        return BASE_PATH_FORM.matcher(path).matches() && !DOT_SEGMENT.matcher(path).find();
    }

    @AssertTrue(message = "the path of " + PUBLIC_URL + " must be the base path " + BASE_PATH + ": with"
            + " KANOP_BASE_PATH=/kanop, KANOP_PUBLIC_URL=https://kanop.example.org/kanop; with the default base path /,"
            + " no path")
    public boolean isPublicUrlUnderBasePath() {
        URI address = isBlank(publicUrl) ? null : baseAddress(publicUrl);
        return address == null || !isBasePathWellFormed()
                || withoutTrailingSlashes(address.getRawPath()).equals(contextPath());
    }

    // An issuer names where its metadata and endpoints are (RFC 8414: issuer + path of each endpoint), and the
    // authorization server builds them from it; under another path they would point outside Kanop. Its host may
    // differ from the public URL's (an operator keeping the issuer of tokens already handed out).
    @AssertTrue(message = "the path of kanop.auth.token.issuer (KANOP_ISSUER) must be the base path " + BASE_PATH
            + ", like the path of " + PUBLIC_URL)
    public boolean isIssuerUnderBasePath() {
        String issuer = auth == null || auth.token() == null ? null : auth.token().issuer();
        URI address = isBlank(issuer) ? null : baseAddress(issuer);
        return address == null || !isBasePathWellFormed()
                || withoutTrailingSlashes(address.getRawPath()).equals(contextPath());
    }

    /** publicUrl without its trailing slashes: the prefix of every absolute link to Kanop. */
    public String publicBaseUrl() {
        return withoutTrailingSlashes(publicUrl);
    }

    /** The servlet context path: empty for "/", otherwise the base path without its trailing slash. */
    public String contextPath() {
        return withoutTrailingSlashes(basePath == null ? "" : basePath.strip());
    }

    private static String withoutTrailingSlashes(String path) {
        return path == null ? "" : path.replaceAll("/+$", "");
    }

    @AssertTrue(message = PUBLIC_URL + " must be an absolute http:// or https:// URL with a host, and no user info,"
            + " query or fragment")
    public boolean isPublicUrlWellFormed() {
        return isBlank(publicUrl) || baseAddress(publicUrl) != null;
    }

    @AssertTrue(message = PUBLIC_URL + " must be an https:// URL; http:// is accepted only on a loopback address"
            + " (localhost, 127.0.0.1, [::1])")
    public boolean isPublicUrlHttps() {
        URI address = isBlank(publicUrl) ? null : baseAddress(publicUrl);
        return !requireHttps || address == null || "https".equalsIgnoreCase(address.getScheme())
                || isLoopback(address.getHost());
    }

    private static URI baseAddress(String url) {
        try {
            URI uri = new URI(url);
            boolean web = "http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme());
            return web && uri.getHost() != null && uri.getRawUserInfo() == null && uri.getRawQuery() == null
                    && uri.getRawFragment() == null ? uri : null;
        } catch (URISyntaxException exception) {
            return null;
        }
    }

    // Literal addresses only, never resolved: a name other than localhost may point anywhere.
    private static boolean isLoopback(String host) {
        if ("localhost".equalsIgnoreCase(host)) {
            return true;
        }
        String literal = host.startsWith("[") && host.endsWith("]") ? host.substring(1, host.length() - 1) : host;
        try {
            return InetAddress.ofLiteral(literal).isLoopbackAddress();
        } catch (IllegalArgumentException exception) {
            return false;
        }
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    /**
     * Server-sent event streams (GET /api/v1/events). enabled is the kill switch: off, the endpoint answers
     * 204 (EventSource stops reconnecting) and no change event is built. replaySize and replayMaxBytes bound
     * the replay buffer (bytes: the JSON length of the items, approximate); queueCapacity bounds the queues of
     * the event builder and of the dispatcher; a stream with more than outboxCapacity unsent messages, or more
     * than outboxMaxBytes of them, has fallen behind and is closed, and a longer replay is a reset; maxStreams
     * caps the streams of the node (503 beyond); a user opens at most maxOpensPerUser streams per opensPeriod
     * (429 beyond).
     */
    public record Push(
            @DefaultValue("true") boolean enabled,
            @DefaultValue("25s") Duration heartbeat,
            @DefaultValue("30m") Duration timeout,
            @DefaultValue("3s") Duration retry,
            @DefaultValue("2000") @Min(1) int replaySize,
            @DefaultValue("8MB") DataSize replayMaxBytes,
            @DefaultValue("10m") Duration replayAge,
            @DefaultValue("10") @Min(1) int maxStreamsPerUser,
            @DefaultValue("1000") @Min(1) int maxStreams,
            @DefaultValue("20") @Min(1) int maxWatched,
            @DefaultValue("5m") Duration membershipTtl,
            @DefaultValue("10000") @Min(1) int queueCapacity,
            @DefaultValue("1000") @Min(2) int outboxCapacity,
            @DefaultValue("1MB") DataSize outboxMaxBytes,
            @DefaultValue("20") @Min(1) int maxOpensPerUser,
            @DefaultValue("1m") Duration opensPeriod) {
    }

    /**
     * Decoding of uploaded photos, SSO pictures and branding images. At most maxConcurrentDecodes run at once
     * on the node; a decode waits up to decodeWait for its turn, then the request gets 503 with Retry-After.
     */
    public record Images(
            @DefaultValue("2") @Min(1) int maxConcurrentDecodes,
            @DefaultValue("2s") Duration decodeWait) {
    }

    /**
     * Forge integrations. encryptionKey is the base64 of a 32-byte AES key (KANOP_SCM_ENCRYPTION_KEY);
     * without it the application starts but no connection secret can be stored. Forge API calls go
     * only to allowedHosts and internalHosts (exact host names, "host" for any port or "host:port"),
     * over https unless the entry is written http://host[:port]; the hosts of allowedHosts must resolve
     * to public addresses, those of internalHosts may also resolve to the operator's own networks.
     * allowHttp is no longer read (it used to allow plain http for every host): a warning is logged
     * when it is still set.
     */
    public record Scm(
            String encryptionKey,
            @DefaultValue({"github.com", "gitlab.com", "bitbucket.org"}) List<String> allowedHosts,
            @DefaultValue({}) List<String> internalHosts,
            @DefaultValue("false") boolean allowHttp,
            @DefaultValue("1048576") @Min(1) int maxWebhookBytes,
            @DefaultValue("5m") Duration signatureTolerance,
            @DefaultValue("10s") Duration httpTimeout,
            @DefaultValue("5s") Duration pollInterval,
            @DefaultValue("30") @Min(1) int deliveryRetentionDays,
            // A delivery's body hash outlives its payload: the signatures of GitHub, Gitea and Forgejo carry no
            // time, so a captured body is refused as a duplicate only while its hash is kept.
            @DefaultValue("365") @Min(1) int deliveryHashRetentionDays,
            // Tags naming no release yet, kept per linked repository until such a release exists.
            @DefaultValue("100") @Min(0) int unmatchedTagsPerRepository) {

        @Override
        public String toString() {
            return "Scm[encryptionKey=" + (encryptionKey == null || encryptionKey.isBlank() ? "unset" : "***")
                    + ", allowedHosts=" + allowedHosts + ", internalHosts=" + internalHosts + "]";
        }
    }

    public record Scripting(
            String dir,
            @DefaultValue("manual") Reload reload,
            @DefaultValue @Valid Limits limits,
            @DefaultValue("30") @Min(1) int historyDays,
            // How long a github-format endpoint remembers an accepted body; an older one would be accepted again.
            // Only a digest of the signature is kept, so the default matches the forges' hash retention.
            @DefaultValue("365") @Min(1) int deliveryRetentionDays,
            @DefaultValue("2s") Duration pollInterval,
            @DefaultValue("20") @Min(1) int batchSize,
            @DefaultValue("4") @Min(1) int workers,
            @DefaultValue("1") @Min(1) int jobsPerProject) {

        public boolean enabled() {
            return dir != null && !dir.isBlank();
        }

        public enum Reload {
            MANUAL, WATCH
        }

        // Ceilings: the scripting config folder may lower them, never raise them. Sized for the
        // interpreter-only runtime of a stock JDK.
        public record Limits(
                @DefaultValue("50000000") @Min(1) long statements,
                @DefaultValue("30s") Duration timeout,
                @DefaultValue("3s") Duration syncTimeout,
                @DefaultValue("10s") Duration httpTimeout,
                @DefaultValue("1048576") @Min(1) int httpMaxResponseBytes,
                @DefaultValue("8") @Min(1) int maxConcurrentRuns,
                @DefaultValue("1s") Duration runWait,
                @DefaultValue("1048576") @Min(1) int maxTypedArrayLength,
                @DefaultValue("16777216") @Min(1) int maxStringLength) {
        }
    }

    public record Mail(@DefaultValue("kanop@localhost") String from) {

        // InternetAddress encodes the display name as RFC 2047 when needed.
        public InternetAddress sender(String displayName) {
            try {
                return new InternetAddress(from, displayName, StandardCharsets.UTF_8.name());
            } catch (UnsupportedEncodingException exception) {
                throw new IllegalStateException(exception);
            }
        }
    }

    public record Reports(String timeZone) {
    }

    public record Auth(
            @DefaultValue("false") boolean registrationEnabled,
            @DefaultValue @Valid Lockout lockout,
            @DefaultValue @Valid PasswordReset passwordReset,
            @DefaultValue @Valid EmailVerification emailVerification,
            @DefaultValue Sso sso,
            @DefaultValue Token token,
            @DefaultValue @Valid Pat pat,
            List<Client> clients) {
    }

    public record PasswordReset(
            @DefaultValue("1h") Duration ttl,
            @DefaultValue("3") @Min(1) int maxRequestsPerHour) {
    }

    // Links sent to a new self-registered account; the registration mail counts in maxRequestsPerHour.
    // pendingAccountTtl: a self-registered account still waiting for its link after that long, from its creation,
    // is deleted, unless it was given a place in a team or a project.
    public record EmailVerification(
            @DefaultValue("24h") Duration ttl,
            @DefaultValue("3") @Min(1) int maxRequestsPerHour,
            @DefaultValue("30d") Duration pendingAccountTtl) {
    }

    // oidcPictureClaim / samlPictureAttribute: where the identity provider's picture URL is read; SAML has
    // no standard attribute, so none is read unless one is configured.
    public record Sso(
            @DefaultValue("false") boolean autoProvision,
            @DefaultValue Map<String, String> names,
            @DefaultValue("picture") String oidcPictureClaim,
            String samlPictureAttribute) {
    }

    public record Pat(
            @DefaultValue("30") @Min(1) int defaultDays,
            @DefaultValue("365") @Min(1) int maxDays,
            @DefaultValue("20") @Min(1) int maxActive) {

        @AssertTrue(message = "default-days must not exceed max-days")
        public boolean isDefaultWithinMax() {
            return defaultDays <= maxDays;
        }
    }

    /**
     * Failed password checks (sign-in, current password of a signed-in user), counted in memory per instance.
     * maxAttempts per account and source address, sourceMaxAttempts per source address over all accounts,
     * accountMaxAttempts per account over the addresses it never signed in from within knownSourceTtl. Beyond a
     * limit the checks from that source are refused with 429 for initialDelay, doubled at every further failure
     * up to duration; one check is allowed between two waits. Failures are forgotten after resetAfter without any.
     * The account itself is never locked: tokens and single sign-on keep working.
     */
    public record Lockout(
            @DefaultValue("5") @Min(1) int maxAttempts,
            @DefaultValue("20") @Min(1) int sourceMaxAttempts,
            @DefaultValue("50") @Min(1) int accountMaxAttempts,
            @DefaultValue("1m") Duration initialDelay,
            @DefaultValue("15m") Duration duration,
            @DefaultValue("1h") Duration resetAfter,
            @DefaultValue("30d") Duration knownSourceTtl) {
    }

    public record Token(
            String issuer,
            String keystore,
            String keystorePassword,
            @DefaultValue("kanop") String keyAlias,
            @DefaultValue("false") boolean allowGeneratedKey,
            @DefaultValue("15m") Duration accessTokenTtl,
            @DefaultValue("8h") Duration refreshTokenTtl) {
    }

    public record Client(
            String clientId,
            List<String> redirectUris,
            @DefaultValue({"openid", "profile"}) List<String> scopes) {
    }

    public record Admin(String username, String password, String email) {
    }
}
