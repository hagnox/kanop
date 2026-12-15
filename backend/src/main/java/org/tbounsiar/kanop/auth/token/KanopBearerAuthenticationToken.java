// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.token;

import java.io.Serial;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Map;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.AbstractOAuth2TokenAuthenticationToken;
import org.tbounsiar.kanop.auth.KanopPrincipal;

public class KanopBearerAuthenticationToken extends AbstractOAuth2TokenAuthenticationToken<Jwt> {

    @Serial
    private static final long serialVersionUID = 1L;

    private final TokenLimits limits;

    public KanopBearerAuthenticationToken(Jwt jwt, KanopPrincipal principal,
                                          Collection<? extends GrantedAuthority> scopeAuthorities,
                                          TokenLimits limits) {
        super(jwt, principal, jwt, merge(principal, scopeAuthorities));
        this.limits = limits;
        setAuthenticated(true);
    }

    public TokenLimits getLimits() {
        return limits;
    }

    @Override
    public Map<String, Object> getTokenAttributes() {
        return getToken().getClaims();
    }

    @Override
    public String getName() {
        return ((KanopPrincipal) getPrincipal()).getUsername();
    }

    private static Collection<GrantedAuthority> merge(KanopPrincipal principal,
                                                      Collection<? extends GrantedAuthority> scopes) {
        Collection<GrantedAuthority> all = new ArrayList<>(principal.getAuthorities());
        all.addAll(scopes);
        return all;
    }
}
