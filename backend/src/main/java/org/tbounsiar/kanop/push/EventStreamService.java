// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.token.KanopBearerAuthenticationToken;
import org.tbounsiar.kanop.auth.token.TokenLimits;
import org.tbounsiar.kanop.config.KanopProperties;

@Service
@RequiredArgsConstructor
public class EventStreamService {

    private final EventStreams streams;
    private final StreamOpenLimiter limiter;
    private final SessionRegistry sessionRegistry;
    private final KanopProperties properties;

    /**
     * Opens a stream for the caller. Events are filtered per recipient, so any authenticated user may connect;
     * {@code watch} only adds public projects, checked again for each event. The admin flag is read from the
     * user row for each event, not from the principal: a session keeps the flag of its login. Opens are rate
     * limited per user (429).
     */
    @PreAuthorize("isAuthenticated()")
    public SseEmitter open(List<String> watch, String lastEventId, String sessionId) {
        Long userId = CurrentUser.id();
        Jwt token = SecurityContextHolder.getContext().getAuthentication()
                instanceof KanopBearerAuthenticationToken bearer ? bearer.getToken() : null;
        String trackedSession = token == null && sessionId != null
                && sessionRegistry.getSessionInformation(sessionId) != null ? sessionId : null;
        Set<Long> watched = watched(watch);
        limiter.acquire(userId);
        return streams.open(userId, watched, trackedSession, token, TokenLimits.current(), lastEventId);
    }

    private Set<Long> watched(List<String> watch) {
        Set<Long> ids = new LinkedHashSet<>();
        for (String value : watch == null ? List.<String>of() : watch) {
            ids.add(projectId(value));
        }
        if (ids.size() > properties.push().maxWatched()) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "At most " + properties.push().maxWatched() + " watched projects");
        }
        return ids;
    }

    private static Long projectId(String value) {
        try {
            long id = Long.parseLong(value.strip());
            if (id > 0) {
                return id;
            }
        } catch (NumberFormatException exception) {
            // reported below
        }
        throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR, "watch takes project ids");
    }
}
