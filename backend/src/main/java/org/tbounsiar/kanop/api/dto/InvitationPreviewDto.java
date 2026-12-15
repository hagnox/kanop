// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;

/**
 * What the registration page shows for an invitation link. targetType: PROJECT, TEAM or PORTFOLIO. approvalNeeded: the link was
 * not mailed, so an administrator activates the account created with it.
 */
public record InvitationPreviewDto(String email, String targetType, String targetName, String role,
                                   String invitedBy, Instant expiresAt, boolean approvalNeeded) {
}
