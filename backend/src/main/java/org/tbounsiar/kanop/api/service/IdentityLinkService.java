// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.LinkStartDto;
import org.tbounsiar.kanop.api.dto.LinkedIdentityDto;
import org.tbounsiar.kanop.api.dto.SsoProviderDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.model.UserIdentity;
import org.tbounsiar.kanop.api.repository.UserIdentityRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.external.LinkIntent;
import org.tbounsiar.kanop.auth.external.SsoProviders;

@Service
@RequiredArgsConstructor
public class IdentityLinkService {

    private static final Duration INTENT_TTL = Duration.ofMinutes(5);

    private final UserIdentityRepository identityRepository;
    private final UserRepository userRepository;
    private final SsoProviders providers;

    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public List<LinkedIdentityDto> list() {
        return identityRepository.findByUserIdOrderByCreatedAtAscIdAsc(CurrentUser.id()).stream()
                .map(LinkedIdentityDto::of)
                .toList();
    }

    // The session is opened only after the checks: a refused call must not hand out a session cookie.
    @PreAuthorize("isAuthenticated()")
    public LinkStartDto startLink(String registrationId, HttpServletRequest request) {
        Long userId = BrowserSession.userId("Identities can only be linked from a browser session");
        SsoProviderDto provider = providers.find(registrationId);
        if (provider == null) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROVIDER_NOT_FOUND);
        }
        request.getSession().setAttribute(LinkIntent.ATTRIBUTE,
                new LinkIntent(userId, registrationId, Instant.now().plus(INTENT_TTL)));
        return new LinkStartDto(provider.loginUrl());
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional
    public void unlink(Long identityId) {
        Long userId = BrowserSession.userId("Identities can only be unlinked from a browser session");
        UserIdentity identity = identityRepository.findByIdAndUserId(identityId, userId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.IDENTITY_NOT_FOUND));
        User user = userRepository.findById(userId).orElseThrow();
        if (user.getPasswordHash() == null && identityRepository.countByUserId(userId) <= 1) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.LAST_LOGIN_METHOD);
        }
        identityRepository.delete(identity);
    }
}
