// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.endpoint;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.tbounsiar.kanop.api.dto.ErrorResponse;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScriptKind;
import org.tbounsiar.kanop.api.model.ScriptRunStatus;
import org.tbounsiar.kanop.api.service.ProjectService;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.token.TokenLimits;
import org.tbounsiar.kanop.common.RequestBodies;
import org.tbounsiar.kanop.common.net.ClientAddress;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.config.security.ProjectSecurity;
import org.tbounsiar.kanop.scripting.ConditionalOnScripting;
import org.tbounsiar.kanop.scripting.ScriptHistory;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition.BearerSecretAuth;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition.HmacAuth;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition.KanopAuth;
import org.tbounsiar.kanop.scripting.config.EndpointDefinition.RateLimit;
import org.tbounsiar.kanop.scripting.config.RegistrySnapshot;
import org.tbounsiar.kanop.scripting.config.RegistrySnapshot.EndpointMatch;
import org.tbounsiar.kanop.scripting.config.ScriptRegistry;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure.Reason;
import org.tbounsiar.kanop.scripting.engine.ScriptInvocation;
import org.tbounsiar.kanop.scripting.engine.ScriptResult;
import org.tbounsiar.kanop.scripting.engine.ScriptRunner;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.NullNode;
import tools.jackson.databind.node.ObjectNode;

// Runs custom endpoints (S7). Order: route, method, body size, authentication, project and roles,
// rate limit, JSON body and schema, script. The script gets {method, path, params, query, headers,
// body, caller}; it returns {status 200-499, headers?, body}. Script errors are a generic 500, never
// their message.
@Slf4j
@Service
@ConditionalOnScripting
@RequiredArgsConstructor
public class ScriptEndpointService {

    private static final Set<String> FORWARDED_HEADERS = Set.of("content-type", "accept", "user-agent",
            "x-request-id", "x-correlation-id");
    // Not signed by GitHub; a body is accepted once, so they cannot be changed on a resent delivery.
    private static final Set<String> GITHUB_HEADERS = Set.of("x-github-event", "x-github-delivery", "x-github-hook-id");
    private static final Set<String> RESPONSE_HEADERS = Set.of("location", "cache-control", "etag", "x-request-id",
            "retry-after");
    // Failed authentications allowed per signed endpoint and client network before calls are refused, so
    // a shared secret cannot be brute-forced. Keyed by endpoint so that failures on one endpoint never
    // block another, and kept off kanop endpoints so that sessions and tokens are never blocked by them.
    static final RateLimit AUTH_FAILURES = new RateLimit(20, 60);
    // The newline keeps these keys apart from the caller keys of rateKey.
    private static final String AUTH_FAILURES_CALLER = "\nauth-failures@";
    static final String SIGNATURE_CALLER = "signature";
    static final String SECRET_CALLER = "secret";

    private final ScriptRegistry registry;
    private final ScriptRunner runner;
    private final ScriptHistory history;
    private final EndpointSignatures signatures;
    private final EndpointRateLimiter rateLimiter;
    private final ProjectService projectService;
    private final ProjectSecurity security;
    private final JsonMapper jsonMapper;
    private final KanopProperties properties;

    // Each endpoint declares its own authentication (Kanop user with project roles, or a signature or
    // secret), checked below before the script runs.
    @PreAuthorize("permitAll()")
    public ResponseEntity<?> handle(HttpServletRequest request) {
        RegistrySnapshot snapshot = registry.snapshot();
        String path = request.getRequestURI().substring(request.getContextPath().length());
        EndpointMatch match = snapshot.endpoint(path)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.NOT_FOUND, "Unknown endpoint"));
        EndpointDefinition endpoint = match.endpoint();
        HttpMethod method = HttpMethod.valueOf(request.getMethod());
        if (!endpoint.methods().contains(method)) {
            return error(HttpStatus.METHOD_NOT_ALLOWED, Code.METHOD_NOT_ALLOWED, "Method not allowed",
                    HttpHeaders.ALLOW, endpoint.methods().stream().map(HttpMethod::name).sorted()
                            .collect(Collectors.joining(", ")));
        }
        if (github(endpoint) && request.getQueryString() != null) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_REQUEST,
                    "This endpoint takes no query string: only the body is signed");
        }
        byte[] body = RequestBodies.read(request, endpoint.maxBodyBytes());
        String caller;
        if (endpoint.auth() instanceof KanopAuth kanop) {
            caller = authorizeUser(endpoint, kanop, match);
        } else {
            String failures = AUTH_FAILURES_CALLER + ClientAddress.network(request.getRemoteAddr());
            long blocked = rateLimiter.peek(endpoint.name(), failures);
            if (blocked > 0) {
                return error(HttpStatus.TOO_MANY_REQUESTS, Code.RATE_LIMITED, "Too many failed authentications",
                        HttpHeaders.RETRY_AFTER, String.valueOf(blocked));
            }
            caller = verifySigned(endpoint, request, path, body, failures);
        }
        long wait = rateLimiter.acquire(endpoint.name(), rateKey(caller, request), endpoint.rateLimit());
        if (wait > 0) {
            return error(HttpStatus.TOO_MANY_REQUESTS, Code.RATE_LIMITED, "Too many requests",
                    HttpHeaders.RETRY_AFTER, String.valueOf(wait));
        }
        JsonNode json = json(body);
        if (endpoint.schema() != null) {
            Map<String, String> errors = endpoint.schema().validate(json);
            if (!errors.isEmpty()) {
                return ResponseEntity.badRequest()
                        .body(new ErrorResponse(Code.VALIDATION_ERROR.name(), "Validation failed", errors));
            }
        }
        return run(snapshot, endpoint, method, path, match, request, json, caller);
    }

    private String authorizeUser(EndpointDefinition endpoint, KanopAuth kanop, EndpointMatch match) {
        KanopPrincipal principal = CurrentUser.get().orElseThrow(() ->
                new ApiRuntimeException(HttpStatus.UNAUTHORIZED, Code.UNAUTHENTICATED));
        if (endpoint.runAs() == null && principal.admin()) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN,
                    "An administrator cannot call an endpoint that runs as the caller");
        }
        // The script would run as another account, outside the projects the token is limited to.
        if (endpoint.runAs() != null) {
            TokenLimits.current().requireAllProjects();
        }
        String projectKey = match.variables().get(EndpointDefinition.PROJECT_KEY);
        if (projectKey != null) {
            Long projectId = projectService.idOf(projectKey);
            if (!kanop.roles().isEmpty() && !security.hasAnyRole(projectId, kanop.roles())) {
                throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN);
            }
        }
        return String.valueOf(principal.id());
    }

    // Counts each 401 against the endpoint and client address before passing it on.
    private String verifySigned(EndpointDefinition endpoint, HttpServletRequest request, String path, byte[] body,
                                String failures) {
        try {
            if (endpoint.auth() instanceof HmacAuth hmac) {
                signatures.verifyHmac(endpoint.name(), hmac, request, path, body);
                return SIGNATURE_CALLER;
            }
            signatures.verifyBearer(endpoint.name(), (BearerSecretAuth) endpoint.auth(), request);
            return SECRET_CALLER;
        } catch (ApiRuntimeException exception) {
            if (exception.getStatus() == HttpStatus.UNAUTHORIZED) {
                rateLimiter.acquire(endpoint.name(), failures, AUTH_FAILURES);
            }
            throw exception;
        }
    }

    private ResponseEntity<?> run(RegistrySnapshot snapshot, EndpointDefinition endpoint, HttpMethod method,
                                  String path, EndpointMatch match, HttpServletRequest request, JsonNode body,
                                  String caller) {
        ObjectNode input = jsonMapper.createObjectNode();
        input.put("method", method.name());
        input.put("path", path);
        input.set("params", jsonMapper.valueToTree(match.variables()));
        ObjectNode query = input.putObject("query");
        request.getParameterMap().forEach((name, values) -> {
            if (values.length > 0) {
                query.put(name, values[0]);
            }
        });
        ObjectNode headers = input.putObject("headers");
        Stream.concat(FORWARDED_HEADERS.stream(), github(endpoint) ? GITHUB_HEADERS.stream() : Stream.empty())
                .forEach(name -> Optional.ofNullable(request.getHeader(name))
                        .ifPresent(value -> headers.put(name, value)));
        input.set("body", body);
        input.put("caller", CurrentUser.get().map(KanopPrincipal::getUsername).orElse(null));

        // GET skips the CSRF check, so a cross-site page could trigger it with the caller's session.
        boolean readOnly = method == HttpMethod.GET;
        ScriptResult result = runner.run(new ScriptInvocation(endpoint.name(), endpoint.script(), snapshot.sandbox(),
                snapshot.settings(), endpoint.limits(), endpoint.runAs(), input, readOnly, 1));
        String trigger = method.name() + " " + EndpointDefinition.PREFIX + endpoint.path();
        String runAs = endpoint.runAs() == null ? "caller" : endpoint.runAs();
        if (!result.succeeded()) {
            history.record(ScriptKind.ENDPOINT, endpoint.name(), ScriptRunStatus.FAILED, result, trigger, runAs, null,
                    caller);
            log.warn("Endpoint {} failed ({})", endpoint.name(), result.failure().reason());
            if (result.failure().reason() == Reason.TIMEOUT) {
                throw new ApiRuntimeException(HttpStatus.GATEWAY_TIMEOUT, Code.SCRIPT_TIMEOUT, "The script timed out");
            }
            if (result.failure().reason() == Reason.BUSY) {
                throw ScriptFailure.busyAnswer();
            }
            throw new ApiRuntimeException(HttpStatus.INTERNAL_SERVER_ERROR, Code.SCRIPT_ERROR, "The script failed");
        }
        ResponseEntity<?> response = response(endpoint, result.output());
        history.record(ScriptKind.ENDPOINT, endpoint.name(),
                response.getStatusCode().is5xxServerError() ? ScriptRunStatus.FAILED : ScriptRunStatus.SUCCESS,
                result, trigger, runAs, null, caller);
        return response;
    }

    private ResponseEntity<?> response(EndpointDefinition endpoint, JsonNode output) {
        if (output == null || output.isNull()) {
            return ResponseEntity.noContent().build();
        }
        JsonNode status = output.get("status");
        if (!output.isObject() || status == null || !status.isIntegralNumber()
                || status.asInt() < 200 || status.asInt() > 499) {
            log.warn("Endpoint {} returned an invalid response", endpoint.name());
            throw new ApiRuntimeException(HttpStatus.INTERNAL_SERVER_ERROR, Code.SCRIPT_ERROR, "The script failed");
        }
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(status.asInt());
        JsonNode headers = output.get("headers");
        if (headers != null && headers.isObject()) {
            for (String name : headers.propertyNames()) {
                String lower = name.toLowerCase(Locale.ROOT);
                if (RESPONSE_HEADERS.contains(lower) && headers.get(name).isString()) {
                    // All control characters, not only CR and LF: browsers drop tabs from a URL, so
                    // "/<tab>/host" would pass the origin check and then redirect to //host.
                    String value = headers.get(name).stringValue().replaceAll("\\p{Cc}", "");
                    if (!lower.equals("location") || sameOrigin(value)) {
                        builder.header(lower, value);
                    }
                }
            }
        }
        JsonNode body = output.get("body");
        if (body == null || body.isNull()) {
            return builder.build();
        }
        return builder.contentType(MediaType.APPLICATION_JSON).body(body);
    }

    // No open redirect: a relative path, or an absolute URL under KANOP_PUBLIC_URL.
    private boolean sameOrigin(String location) {
        if (location.startsWith("/")) {
            return !location.startsWith("//") && !location.startsWith("/\\");
        }
        String base = properties.publicBaseUrl();
        return location.equals(base) || location.startsWith(base + "/");
    }

    private JsonNode json(byte[] body) {
        if (body.length == 0) {
            return NullNode.getInstance();
        }
        try {
            return jsonMapper.readTree(body);
        } catch (JacksonException exception) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_REQUEST, "The body must be JSON");
        }
    }

    private static boolean github(EndpointDefinition endpoint) {
        return endpoint.auth() instanceof HmacAuth hmac && hmac.github();
    }

    // Users are limited one by one; signed callers share a bucket per client network.
    private static String rateKey(String caller, HttpServletRequest request) {
        return caller.equals(SIGNATURE_CALLER) || caller.equals(SECRET_CALLER)
                ? caller + "@" + ClientAddress.network(request.getRemoteAddr()) : caller;
    }

    private static ResponseEntity<ErrorResponse> error(HttpStatus status, Code code, String message, String header,
                                                       String value) {
        return ResponseEntity.status(status).header(header, value).body(ErrorResponse.of(code.name(), message));
    }
}
