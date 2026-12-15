// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.ChangePasswordRequest;
import org.tbounsiar.kanop.api.dto.PreferencesDto;
import org.tbounsiar.kanop.api.dto.UpdatePreferencesRequest;
import org.tbounsiar.kanop.api.dto.UpdateProfileRequest;
import org.tbounsiar.kanop.api.dto.UserDto;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;

@Service
@RequiredArgsConstructor
public class UserService {

    private static final int SEARCH_LIMIT = 20;

    private final UserRepository userRepository;
    private final UserAccounts accounts;
    private final EmailChangeService emailChanges;

    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public UserDto me() {
        return UserDto.of(currentEntity());
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional
    public UserDto updateMe(UpdateProfileRequest request) {
        User user = currentEntity();
        boolean emailChange = accounts.changesEmail(user, request.email());
        if (emailChange) {
            requireEmailChangeAllowed(user, request.currentPassword());
        }
        accounts.rename(user, request.firstName(), request.lastName());
        if (emailChange) {
            emailChanges.request(user, request.email());
        }
        return UserDto.of(user);
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public PreferencesDto preferences() {
        return PreferencesDto.of(currentEntity());
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional
    public PreferencesDto updatePreferences(UpdatePreferencesRequest request) {
        User user = currentEntity();
        user.setEmailNotifications(request.emailNotifications());
        user.setLanguage(request.language());
        return PreferencesDto.of(user);
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional
    public void changePassword(ChangePasswordRequest request) {
        User user = currentEntity();
        accounts.requireCurrentPassword(user, request.currentPassword());
        accounts.replacePassword(user, request.newPassword());
    }

    // People outside the caller's teams and projects are listed only for their exact username: inviting
    // them keeps working, while names and photos of the whole instance are not browsable.
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public List<UserSummaryDto> search(String query) {
        String pattern = SearchPatterns.contains(query);
        KanopPrincipal caller = CurrentUser.require();
        return userRepository.search(pattern, query.trim().toLowerCase(Locale.ROOT), caller.id(), caller.admin(),
                        PageRequest.of(0, SEARCH_LIMIT)).stream()
                .map(UserSummaryDto::of)
                .toList();
    }

    // The e-mail receives the password reset links. Changing it needs the browser session and the current
    // password, which a leaked token does not give. Without a password there is nothing to check it with.
    private void requireEmailChangeAllowed(User user, String currentPassword) {
        BrowserSession.require("The e-mail can only be changed from a browser session");
        if (user.getPasswordHash() == null) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.EMAIL_CHANGE_REQUIRES_ADMIN,
                    "This account has no password: an administrator can change its e-mail");
        }
        accounts.requireCurrentPassword(user, currentPassword);
    }

    private User currentEntity() {
        return userRepository.findById(CurrentUser.id())
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.NOT_FOUND));
    }
}
