// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.InvitationDto;
import org.tbounsiar.kanop.api.dto.InvitationPreviewDto;
import org.tbounsiar.kanop.api.dto.InvitationSentDto;
import org.tbounsiar.kanop.api.dto.PortfolioInvitationRequest;
import org.tbounsiar.kanop.api.dto.ProjectInvitationRequest;
import org.tbounsiar.kanop.api.dto.TeamInvitationRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Invitation;
import org.tbounsiar.kanop.api.model.InvitationSend;
import org.tbounsiar.kanop.api.model.Portfolio;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.InvitationRepository;
import org.tbounsiar.kanop.api.repository.InvitationSendRepository;
import org.tbounsiar.kanop.api.repository.PortfolioRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.TeamRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.SignedInEvent;
import org.tbounsiar.kanop.auth.external.SsoLoginEvent;

/**
 * Invitations by e-mail (legacy Invitation). The address need not have an account: the link registers one, and an
 * account with that address gets the roles when it next signs in. Inviting the same address again to the same project,
 * team or portfolio changes the role and replaces the link.
 */
@Service
@RequiredArgsConstructor
public class InvitationService {

    static final Duration VALIDITY = Duration.ofDays(14);
    // Each invitation mails an address nobody vouched for: a cap keeps one account from using Kanop to spam.
    static final int MAX_PER_HOUR = 30;

    private final InvitationRepository invitations;
    private final InvitationSendRepository sends;
    private final ProjectRepository projectRepository;
    private final TeamRepository teamRepository;
    private final PortfolioRepository portfolioRepository;
    private final UserRepository userRepository;
    private final LinkSecrets secrets;
    private final AccountNotifier notifier;
    private final OutgoingMail mail;
    private final PublicLinks links;
    private final InvitationAcceptance acceptance;

    @PreAuthorize("@security.visible(#projectId) and @security.smWritable(#projectId)")
    @Transactional(readOnly = true)
    public List<InvitationDto> listForProject(Long projectId) {
        Instant now = Instant.now();
        return invitations.findByProjectIdOrderByCreatedAtDesc(projectId).stream()
                .map(invitation -> InvitationDto.of(invitation, now))
                .toList();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.smWritable(#projectId)")
    @Transactional
    public InvitationSentDto inviteToProject(Long projectId, ProjectInvitationRequest request) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
        ProjectRole role = request.role();
        if (role != ProjectRole.PRODUCT_OWNER && role != ProjectRole.STAKEHOLDER) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_ROLE_SET,
                    "Invite Scrum Masters and Team Members to the team of the project");
        }
        if (role == ProjectRole.STAKEHOLDER && !project.isPrivateProject()) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.STAKEHOLDER_ON_PUBLIC_PROJECT);
        }
        String email = UserAccounts.normalizedEmail(request.email());
        Invitation invitation = invitations.findByProjectIdAndEmail(projectId, email).orElseGet(() -> {
            Invitation created = new Invitation();
            created.setProject(project);
            created.setEmail(email);
            return created;
        });
        invitation.setProjectRole(role);
        return send(invitation, "invitation.project", project.getName());
    }

    @PreAuthorize("@security.visible(#projectId) and @security.smWritable(#projectId)")
    @Transactional
    public void revokeFromProject(Long projectId, Long invitationId) {
        invitations.delete(invitations.findByIdAndProjectId(invitationId, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.INVITATION_NOT_FOUND)));
    }

    @PreAuthorize("@teamSecurity.visible(#teamId) and @teamSecurity.isManager(#teamId)")
    @Transactional(readOnly = true)
    public List<InvitationDto> listForTeam(Long teamId) {
        Instant now = Instant.now();
        return invitations.findByTeamIdOrderByCreatedAtDesc(teamId).stream()
                .map(invitation -> InvitationDto.of(invitation, now))
                .toList();
    }

    @PreAuthorize("@teamSecurity.visible(#teamId) and @teamSecurity.isManager(#teamId)")
    @Transactional
    public InvitationSentDto inviteToTeam(Long teamId, TeamInvitationRequest request) {
        Team team = teamRepository.findById(teamId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.TEAM_NOT_FOUND));
        String email = UserAccounts.normalizedEmail(request.email());
        Invitation invitation = invitations.findByTeamIdAndEmail(teamId, email).orElseGet(() -> {
            Invitation created = new Invitation();
            created.setTeam(team);
            created.setEmail(email);
            return created;
        });
        invitation.setTeamRole(request.role());
        return send(invitation, "invitation.team", team.getName());
    }

    @PreAuthorize("@teamSecurity.visible(#teamId) and @teamSecurity.isManager(#teamId)")
    @Transactional
    public void revokeFromTeam(Long teamId, Long invitationId) {
        invitations.delete(invitations.findByIdAndTeamId(invitationId, teamId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.INVITATION_NOT_FOUND)));
    }

    @PreAuthorize("@portfolioSecurity.visible(#portfolioId) and @portfolioSecurity.isBusinessOwner(#portfolioId)")
    @Transactional(readOnly = true)
    public List<InvitationDto> listForPortfolio(Long portfolioId) {
        Instant now = Instant.now();
        return invitations.findByPortfolioIdOrderByCreatedAtDesc(portfolioId).stream()
                .map(invitation -> InvitationDto.of(invitation, now))
                .toList();
    }

    @PreAuthorize("@portfolioSecurity.visible(#portfolioId) and @portfolioSecurity.isBusinessOwner(#portfolioId)")
    @Transactional
    public InvitationSentDto inviteToPortfolio(Long portfolioId, PortfolioInvitationRequest request) {
        Portfolio portfolio = portfolioRepository.findById(portfolioId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PORTFOLIO_NOT_FOUND));
        String email = UserAccounts.normalizedEmail(request.email());
        Invitation invitation = invitations.findByPortfolioIdAndEmail(portfolioId, email).orElseGet(() -> {
            Invitation created = new Invitation();
            created.setPortfolio(portfolio);
            created.setEmail(email);
            return created;
        });
        invitation.setPortfolioRole(request.role());
        return send(invitation, "invitation.portfolio", portfolio.getName());
    }

    @PreAuthorize("@portfolioSecurity.visible(#portfolioId) and @portfolioSecurity.isBusinessOwner(#portfolioId)")
    @Transactional
    public void revokeFromPortfolio(Long portfolioId, Long invitationId) {
        invitations.delete(invitations.findByIdAndPortfolioId(invitationId, portfolioId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.INVITATION_NOT_FOUND)));
    }

    // Public: the secret of the link is the proof, and it shows only what the mail already said.
    @PreAuthorize("permitAll()")
    @Transactional(readOnly = true)
    public InvitationPreviewDto preview(String token) {
        Invitation invitation = valid(token).orElseThrow(InvitationService::invalid);
        User inviter = invitation.getInvitedBy();
        String invitedBy = inviter == null ? null : inviter.getFirstName() + " " + inviter.getLastName();
        String targetType;
        String targetName;
        if (invitation.getProject() != null) {
            targetType = "PROJECT";
            targetName = invitation.getProject().getName();
        } else if (invitation.getTeam() != null) {
            targetType = "TEAM";
            targetName = invitation.getTeam().getName();
        } else {
            targetType = "PORTFOLIO";
            targetName = invitation.getPortfolio().getName();
        }
        return new InvitationPreviewDto(invitation.getEmail(), targetType, targetName, invitation.role(), invitedBy,
                invitation.getExpiresAt(), !invitation.isMailed());
    }

    /** The unexpired invitation of a link. */
    Optional<Invitation> invitation(String token) {
        return valid(token);
    }

    void acceptAll(User user) {
        acceptance.acceptAll(user);
    }

    @EventListener
    @Transactional
    public void onSignedIn(SignedInEvent event) {
        acceptFor(event.userId());
    }

    @EventListener
    @Transactional
    public void onSsoLogin(SsoLoginEvent event) {
        acceptFor(event.userId());
    }

    static ApiRuntimeException invalid() {
        return new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVITATION_INVALID,
                "This invitation has expired or was revoked");
    }

    private void acceptFor(Long userId) {
        userRepository.findById(userId).filter(User::isActive).ifPresent(acceptance::acceptAll);
    }

    private Optional<Invitation> valid(String token) {
        Instant now = Instant.now();
        return invitations.findByTokenHash(LinkSecrets.hash(token))
                .filter(invitation -> !invitation.isExpired(now));
    }

    private InvitationSentDto send(Invitation invitation, String mailKey, String targetName) {
        User inviter = userRepository.findById(CurrentUser.id())
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.USER_NOT_FOUND));
        Instant now = Instant.now();
        Instant windowStart = now.minus(Duration.ofHours(1));
        sends.deleteOlder(inviter.getId(), windowStart);
        if (sends.countByUserIdAndSentAtAfter(inviter.getId(), windowStart) >= MAX_PER_HOUR) {
            throw new ApiRuntimeException(HttpStatus.TOO_MANY_REQUESTS, Code.RATE_LIMITED,
                    "Too many invitations sent in the last hour, try again later");
        }
        InvitationSend sent = new InvitationSend();
        sent.setUserId(inviter.getId());
        sent.setSentAt(now);
        sends.save(sent);
        String secret = secrets.newSecret();
        invitation.setTokenHash(LinkSecrets.hash(secret));
        invitation.setInvitedBy(inviter);
        invitation.setExpiresAt(now.plus(VALIDITY));
        boolean mailSent = mail.configured();
        invitation.setMailed(mailSent);
        Invitation saved = invitations.saveAndFlush(invitation);
        String link = links.page("/register?token=" + secret);
        if (mailSent) {
            notifier.sendInvitation(inviter, saved.getEmail(), mailKey, targetName, saved.role(), link,
                    VALIDITY.toDays());
        }
        return new InvitationSentDto(InvitationDto.of(saved, now), mailSent, mailSent ? null : link);
    }
}
