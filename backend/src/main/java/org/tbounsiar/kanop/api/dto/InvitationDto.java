// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.Invitation;

/** A pending invitation; expired ones stay listed until they are renewed or revoked. */
public record InvitationDto(Long id, String email, String role, Long projectId, Long teamId,
                            Long portfolioId,
                            UserSummaryDto invitedBy, Instant createdAt, Instant expiresAt, boolean expired) {

    public static InvitationDto of(Invitation invitation, Instant now) {
        return new InvitationDto(invitation.getId(), invitation.getEmail(), invitation.role(),
                invitation.getProject() == null ? null : invitation.getProject().getId(),
                invitation.getTeam() == null ? null : invitation.getTeam().getId(),
                invitation.getPortfolio() == null ? null : invitation.getPortfolio().getId(),
                invitation.getInvitedBy() == null ? null : UserSummaryDto.of(invitation.getInvitedBy()),
                // Inviting again replaces the link: the invitation counts from its last link.
                invitation.getUpdatedAt(), invitation.getExpiresAt(), invitation.isExpired(now));
    }
}
