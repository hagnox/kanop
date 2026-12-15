// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.internal;

import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.KanopPrincipal;

// The account a password sign-in names, by username or e-mail. Not a UserDetailsService bean: PasswordLoginProvider
// is the only password authentication, and Spring Security warns when both kinds of bean exist.
@Service
@RequiredArgsConstructor
public class LoginAccounts {

    private final UserRepository userRepository;

    public static String normalize(String identifier) {
        return identifier == null ? "" : identifier.trim().toLowerCase(Locale.ROOT);
    }

    // A pending registration signs in like an account without password: BAD_CREDENTIALS after one hash, whatever
    // the password, so that signing in does not tell whether the registered e-mail was free.
    public KanopPrincipal loadUserByUsername(String identifier) throws UsernameNotFoundException {
        String normalized = normalize(identifier);
        return userRepository.findByUsername(normalized)
                .or(() -> userRepository.findByEmail(normalized))
                .map(user -> user.isRegistrationPending() ? KanopPrincipal.external(user) : KanopPrincipal.of(user))
                .orElseThrow(() -> new UsernameNotFoundException("Unknown user"));
    }
}
