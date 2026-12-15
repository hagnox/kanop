// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.external;

import jakarta.servlet.http.HttpSession;
import java.time.Instant;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.external.SsoAuthenticationException.Reason;

@Component
@RequiredArgsConstructor
public class SsoAuthenticator {

    private final ExternalIdentityService identityService;
    private final ApplicationEventPublisher events;

    // claims: OIDC claims or SAML attributes, handed to the login listeners (entitlement mappings).
    public KanopPrincipal authenticate(ExternalIdentity identity, Map<String, ?> claims) {
        KanopPrincipal principal = resolveOrLink(identity);
        events.publishEvent(new SsoLoginEvent(principal.id(), identity.registrationId(), claims,
                identity.issuer(), identity.subject()));
        return principal;
    }

    private KanopPrincipal resolveOrLink(ExternalIdentity identity) {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes) {
            HttpSession session = attributes.getRequest().getSession(false);
            LinkIntent intent = session == null ? null : (LinkIntent) session.getAttribute(LinkIntent.ATTRIBUTE);
            if (intent != null) {
                session.removeAttribute(LinkIntent.ATTRIBUTE);
                return link(intent, identity, attributes);
            }
        }
        return identityService.resolve(identity);
    }

    private KanopPrincipal link(LinkIntent intent, ExternalIdentity identity, ServletRequestAttributes attributes) {
        if (intent.expiresAt().isBefore(Instant.now()) || !intent.registrationId().equals(identity.registrationId())
                || !startedBySessionUser(intent)) {
            throw new SsoAuthenticationException(Reason.INVALID, true);
        }
        try {
            KanopPrincipal principal = identityService.link(intent.userId(), identity);
            attributes.setAttribute(LinkIntent.LINKED_REQUEST_ATTRIBUTE, Boolean.TRUE, RequestAttributes.SCOPE_REQUEST);
            return principal;
        } catch (ApiRuntimeException exception) {
            if (exception.getCode() == Code.IDENTITY_ALREADY_LINKED) {
                throw new SsoAuthenticationException(Reason.ALREADY_LINKED, true);
            }
            throw exception;
        }
    }

    // The callback still runs with the security context loaded from the session holding the intent. The
    // identity is linked only for the user who started the link and is still signed in to that session, so an
    // intent left in a session that someone else signs in to, or that lost its login, links nothing.
    private static boolean startedBySessionUser(LinkIntent intent) {
        return !CurrentUser.viaToken() && intent.userId().equals(CurrentUser.idOrNull());
    }
}
