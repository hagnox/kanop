// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.session.SessionInformation;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/** Browser sessions of a user, as registered at login (form, OIDC or SAML2). */
@Component
@RequiredArgsConstructor
public class UserSessions {

    private final SessionRegistry registry;

    // An expired session is logged out on its next request to the application chain. Inside a transaction
    // the expiry waits for the commit: the in-memory registry cannot be rolled back with the account change.
    public void expireAll(Long userId) {
        AfterCommit.run(() -> expire(userId, null));
    }

    /**
     * Like {@link #expireAll}, but the browser session making this request stays signed in when it is the user's,
     * under a new id: a copy of its old cookie no longer reaches it.
     */
    public void expireOthers(Long userId) {
        String kept = renewCurrentSessionOf(userId);
        AfterCommit.run(() -> expire(userId, kept));
    }

    private void expire(Long userId, String keptSessionId) {
        registry.getAllPrincipals().stream()
                .filter(principal -> principal instanceof KanopPrincipal kanop && kanop.id().equals(userId))
                .flatMap(principal -> registry.getAllSessions(principal, false).stream())
                .filter(session -> !session.getSessionId().equals(keptSessionId))
                .forEach(SessionInformation::expireNow);
    }

    // The container announces the new id to the registry through HttpSessionEventPublisher; moving the entry here
    // as well (the event then finds nothing to move) keeps the session expirable where no event is sent (MockMvc).
    private String renewCurrentSessionOf(Long userId) {
        if (CurrentUser.viaToken() || !userId.equals(CurrentUser.idOrNull())
                || !(RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes)) {
            return null;
        }
        HttpServletRequest request = attributes.getRequest();
        HttpSession session = request.getSession(false);
        if (session == null) {
            return null;
        }
        String previousId = session.getId();
        SessionInformation registered = registry.getSessionInformation(previousId);
        String renewedId = request.changeSessionId();
        if (registered != null && registry.getSessionInformation(renewedId) == null) {
            registry.removeSessionInformation(previousId);
            registry.registerNewSession(renewedId, registered.getPrincipal());
        }
        return renewedId;
    }
}
