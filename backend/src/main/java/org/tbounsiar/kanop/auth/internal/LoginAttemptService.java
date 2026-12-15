// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.internal;

import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.repository.UserRepository;

// Failed password checks are counted by LoginThrottle, in memory.
@Service
@RequiredArgsConstructor
public class LoginAttemptService {

    private final UserRepository userRepository;

    @Transactional
    public void recordSuccess(Long userId) {
        userRepository.recordSuccessfulLogin(userId, Instant.now());
    }
}
