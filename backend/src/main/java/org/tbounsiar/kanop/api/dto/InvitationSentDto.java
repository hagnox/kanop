// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** link: only when no mail server is configured (mailSent false), for the inviter to pass on by hand. */
public record InvitationSentDto(InvitationDto invitation, boolean mailSent, String link) {
}
