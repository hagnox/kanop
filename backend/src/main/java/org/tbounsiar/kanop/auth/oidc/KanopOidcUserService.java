// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.oidc;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserRequest;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserService;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserService;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.external.ExternalIdentity;
import org.tbounsiar.kanop.auth.external.SsoAuthenticator;

@Component
public class KanopOidcUserService implements OAuth2UserService<OidcUserRequest, OidcUser> {

    private final OAuth2UserService<OidcUserRequest, OidcUser> delegate;
    private final SsoAuthenticator authenticator;

    @Autowired
    public KanopOidcUserService(SsoAuthenticator authenticator) {
        this(new OidcUserService(), authenticator);
    }

    public KanopOidcUserService(OAuth2UserService<OidcUserRequest, OidcUser> delegate,
                                SsoAuthenticator authenticator) {
        this.delegate = delegate;
        this.authenticator = authenticator;
    }

    @Override
    public OidcUser loadUser(OidcUserRequest userRequest) throws OAuth2AuthenticationException {
        OidcUser oidcUser = delegate.loadUser(userRequest);
        ExternalIdentity identity = new ExternalIdentity(
                userRequest.getClientRegistration().getRegistrationId(),
                oidcUser.getIssuer() == null ? null : oidcUser.getIssuer().toString(),
                oidcUser.getSubject(),
                oidcUser.getPreferredUsername(),
                // An unverified address could belong to someone else: the account then gets the placeholder.
                Boolean.TRUE.equals(oidcUser.getEmailVerified()) ? oidcUser.getEmail() : null,
                oidcUser.getGivenName(),
                oidcUser.getFamilyName());
        KanopPrincipal principal = authenticator.authenticate(identity, oidcUser.getClaims());
        return new KanopOidcUser(principal, oidcUser);
    }
}
