// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.oidc;

import java.io.Serial;
import java.util.Map;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.OidcUserInfo;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;

public class KanopOidcUser extends KanopPrincipal implements OidcUser {

    @Serial
    private static final long serialVersionUID = 1L;

    private final OidcUser delegate;

    public KanopOidcUser(KanopPrincipal principal, OidcUser delegate) {
        super(principal);
        this.delegate = delegate;
    }

    @Override
    public Map<String, Object> getClaims() {
        return delegate.getClaims();
    }

    @Override
    public OidcUserInfo getUserInfo() {
        return delegate.getUserInfo();
    }

    @Override
    public OidcIdToken getIdToken() {
        return delegate.getIdToken();
    }

    @Override
    public Map<String, Object> getAttributes() {
        return delegate.getAttributes();
    }
}
