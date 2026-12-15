// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.dto.AuthConfigDto;
import org.tbounsiar.kanop.api.dto.RegisterRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Invitation;
import org.tbounsiar.kanop.auth.external.SsoProviders;
import org.tbounsiar.kanop.config.DocsProperties;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.config.SourceCodeProperties;
import org.tbounsiar.kanop.config.security.DrawioOrigin;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserAccounts accounts;
    private final EmailVerificationService verification;
    private final OutgoingMail mail;
    private final PlatformTransactionManager transactions;
    private final KanopProperties properties;
    private final SsoProviders providers;
    private final DocsProperties docs;
    private final SourceCodeProperties sourceCode;
    private final DrawioOrigin drawio;
    private final InvitationService invitations;

    @PreAuthorize("permitAll()")
    public AuthConfigDto config() {
        boolean registration = properties.auth().registrationEnabled();
        return new AuthConfigDto(registration, registration && !mail.configured(), properties.push().enabled(),
                providers.oidc(), providers.saml2(), docs.url(), drawio.origin(),
                sourceCode.url());
    }

    // Without a mail server no link can be sent: the account stays pending until an administrator activates it, and
    // the registration page says so (registrationNeedsApproval).
    // A registration whose e-mail a concurrent one took between the check and the insert answers like any other
    // taken address: its transaction is lost to the unique key, so the owner is told from a new one.
    @PreAuthorize("permitAll()")
    public void register(RegisterRequest request) {
        Invitation invited = invitation(request);
        if (invited == null && !properties.auth().registrationEnabled()) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.REGISTRATION_DISABLED);
        }
        TransactionTemplate transaction = new TransactionTemplate(transactions);
        try {
            transaction.executeWithoutResult(status -> accounts.register(request).ifPresent(user -> {
                if (invited != null) {
                    user.setRegistrationPending(!invited.isMailed());
                    invitations.acceptAll(user);
                } else if (mail.configured()) {
                    verification.sendLink(user);
                }
            }));
        } catch (ApiRuntimeException exception) {
            if (exception.getCode() != Code.EMAIL_TAKEN) {
                throw exception;
            }
            transaction.executeWithoutResult(status -> accounts.registrationRaced(request.email()));
        }
    }

    // An invitation link opens registration even when it is closed. A mailed link proves the address, so the account is
    // active at once. A link handed over by the inviter, when there is no mail server, proves nothing: anyone may
    // create a team and invite, so the account waits for an administrator like any registration without mail. The
    // address must be the invited one, so a forwarded link cannot give the roles to another address.
    private Invitation invitation(RegisterRequest request) {
        if (request.invitationToken() == null || request.invitationToken().isBlank()) {
            return null;
        }
        Invitation invited = invitations.invitation(request.invitationToken()).orElseThrow(InvitationService::invalid);
        if (!invited.getEmail().equals(UserAccounts.normalizedEmail(request.email()))) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVITATION_INVALID,
                    "Register with the e-mail address the invitation was sent to");
        }
        return invited;
    }
}
