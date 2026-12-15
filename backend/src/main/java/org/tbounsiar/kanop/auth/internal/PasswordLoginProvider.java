// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.internal;

import java.util.UUID;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.authentication.WebAuthenticationDetails;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.common.net.ClientAddress;

/**
 * Form login. Nothing about the account is told before its password matched: an unknown user, an account without
 * password, a disabled one and a wrong password all answer BAD_CREDENTIALS after one password hash, and only the
 * right password of a disabled account gets ACCOUNT_DISABLED. LoginThrottle reserves the check first.
 */
@Component
public class PasswordLoginProvider extends DaoAuthenticationProvider {

    private final LoginThrottle throttle;
    private final PasswordEncoder passwordEncoder;
    private final String passwordlessHash;

    public PasswordLoginProvider(LoginAccounts accounts, PasswordEncoder passwordEncoder, LoginThrottle throttle) {
        super(accounts::loadUserByUsername);
        setPasswordEncoder(passwordEncoder);
        setPreAuthenticationChecks(user -> {
        });
        setPostAuthenticationChecks(PasswordLoginProvider::requireEnabled);
        this.throttle = throttle;
        this.passwordEncoder = passwordEncoder;
        this.passwordlessHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    @Override
    public Authentication authenticate(Authentication authentication) throws AuthenticationException {
        try (LoginThrottle.Attempt attempt = throttle.reserve(authentication.getName(), source(authentication))) {
            try {
                Authentication result = super.authenticate(authentication);
                attempt.passed();
                return result;
            } catch (DisabledException exception) {
                attempt.passed();
                throw exception;
            } catch (BadCredentialsException exception) {
                attempt.failed();
                throw exception;
            }
        }
    }

    // An account without password (single sign-on only) costs the hash of a wrong one: answering at once would
    // tell that the account exists.
    @Override
    protected void additionalAuthenticationChecks(UserDetails user, UsernamePasswordAuthenticationToken authentication)
            throws AuthenticationException {
        if (user.getPassword() == null) {
            Object credentials = authentication.getCredentials();
            passwordEncoder.matches(credentials == null ? "" : credentials.toString(), passwordlessHash);
            throw new BadCredentialsException("Bad credentials");
        }
        super.additionalAuthenticationChecks(user, authentication);
    }

    private static void requireEnabled(UserDetails user) {
        if (!user.isEnabled()) {
            throw new DisabledException("User is disabled");
        }
    }

    private static String source(Authentication authentication) {
        return authentication.getDetails() instanceof WebAuthenticationDetails details
                && details.getRemoteAddress() != null ? ClientAddress.network(details.getRemoteAddress()) : null;
    }
}
