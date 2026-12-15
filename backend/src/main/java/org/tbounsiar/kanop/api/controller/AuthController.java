// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.AuthConfigDto;
import org.tbounsiar.kanop.api.dto.EmailChangeConfirmRequest;
import org.tbounsiar.kanop.api.dto.InvitationLookupRequest;
import org.tbounsiar.kanop.api.dto.InvitationPreviewDto;
import org.tbounsiar.kanop.api.dto.PasswordResetConfirmRequest;
import org.tbounsiar.kanop.api.dto.PasswordResetRequest;
import org.tbounsiar.kanop.api.dto.RegisterRequest;
import org.tbounsiar.kanop.api.dto.RegistrationConfirmRequest;
import org.tbounsiar.kanop.api.dto.RegistrationResendRequest;
import org.tbounsiar.kanop.api.service.AuthService;
import org.tbounsiar.kanop.api.service.EmailChangeService;
import org.tbounsiar.kanop.api.service.EmailVerificationService;
import org.tbounsiar.kanop.api.service.InvitationService;
import org.tbounsiar.kanop.api.service.PasswordResetService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final PasswordResetService passwordResetService;
    private final EmailVerificationService emailVerificationService;
    private final EmailChangeService emailChangeService;
    private final InvitationService invitationService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/config")
    public AuthConfigDto config() {
        return authService.config();
    }

    // 202 without a body whether or not the e-mail already had an account, see UserAccounts.register.
    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/register")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void register(@Valid @RequestBody RegisterRequest request) {
        authService.register(request);
    }

    // Public, for the registration page opened from an invitation link; POST keeps the secret out of access logs.
    @AccessLevel(TokenLevel.READ)
    @PostMapping("/invitation")
    public InvitationPreviewDto invitation(@Valid @RequestBody InvitationLookupRequest request) {
        return invitationService.preview(request.token());
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/registration/confirm")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void confirmRegistration(@Valid @RequestBody RegistrationConfirmRequest request) {
        emailVerificationService.confirm(request);
    }

    // 202 without a body for every address; only a pending account gets a new link.
    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/registration/resend")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void resendRegistrationLink(@Valid @RequestBody RegistrationResendRequest request) {
        emailVerificationService.resend(request);
    }

    // Public: the link may be opened in a browser that is not signed in; the token proves the mailbox.
    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/email-change/confirm")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void confirmEmailChange(@Valid @RequestBody EmailChangeConfirmRequest request) {
        emailChangeService.confirm(request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/password-reset/request")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void requestPasswordReset(@Valid @RequestBody PasswordResetRequest request) {
        passwordResetService.request(request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/password-reset/confirm")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void confirmPasswordReset(@Valid @RequestBody PasswordResetConfirmRequest request) {
        passwordResetService.confirm(request);
    }
}
