// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.internal;

import java.util.Locale;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.config.KanopProperties;

@Slf4j
@Component
@RequiredArgsConstructor
public class AdminBootstrap implements ApplicationRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final KanopProperties properties;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        KanopProperties.Admin admin = properties.admin();
        if (isBlank(admin.username()) || isBlank(admin.password()) || userRepository.existsByAdminTrue()) {
            return;
        }
        int length = admin.password().length();
        if (length < PasswordPolicy.MIN_LENGTH || length > PasswordPolicy.MAX_LENGTH) {
            log.warn("Bootstrap admin skipped: the configured password does not satisfy the password policy");
            return;
        }
        String username = admin.username().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByUsername(username)) {
            log.warn("Bootstrap admin skipped: username '{}' already exists and is not an administrator", username);
            return;
        }
        User user = new User();
        user.setUsername(username);
        user.setEmail(isBlank(admin.email()) ? username + "@localhost" : admin.email().trim().toLowerCase(Locale.ROOT));
        user.setFirstName("Administrator");
        user.setLastName("Kanop");
        user.setAdmin(true);
        user.setPasswordHash(passwordEncoder.encode(admin.password()));
        userRepository.save(user);
        log.info("Bootstrap administrator '{}' created", username);
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
