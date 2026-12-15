// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth;

import java.io.Serial;
import java.io.Serializable;
import java.util.Collection;
import java.util.List;
import org.springframework.security.core.AuthenticatedPrincipal;
import org.springframework.security.core.CredentialsContainer;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.tbounsiar.kanop.api.model.User;

public class KanopPrincipal implements UserDetails, AuthenticatedPrincipal, CredentialsContainer, Serializable {

    @Serial
    private static final long serialVersionUID = 1L;

    private final Long id;
    private final String username;
    private final boolean admin;
    private final boolean enabled;
    private String password;

    public KanopPrincipal(Long id, String username, boolean admin, String password, boolean enabled) {
        this.id = id;
        this.username = username;
        this.admin = admin;
        this.password = password;
        this.enabled = enabled;
    }

    protected KanopPrincipal(KanopPrincipal other) {
        this(other.id, other.username, other.admin, null, other.enabled);
    }

    public static KanopPrincipal external(User user) {
        return new KanopPrincipal(user.getId(), user.getUsername(), user.isAdmin(), null, user.isEnabled());
    }

    public static KanopPrincipal of(User user) {
        return new KanopPrincipal(user.getId(), user.getUsername(), user.isAdmin(), user.getPasswordHash(),
                user.isEnabled());
    }

    public Long id() {
        return id;
    }

    public boolean admin() {
        return admin;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return admin
                ? List.of(new SimpleGrantedAuthority("ROLE_USER"), new SimpleGrantedAuthority("ROLE_ADMIN"))
                : List.of(new SimpleGrantedAuthority("ROLE_USER"));
    }

    @Override
    public String getName() {
        return username;
    }

    @Override
    public String getPassword() {
        return password;
    }

    @Override
    public String getUsername() {
        return username;
    }

    @Override
    public boolean isEnabled() {
        return enabled;
    }

    @Override
    public void eraseCredentials() {
        this.password = null;
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof KanopPrincipal principal && id.equals(principal.id);
    }

    @Override
    public int hashCode() {
        return id.hashCode();
    }
}
