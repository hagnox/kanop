// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.DocSpaceMember;
import org.tbounsiar.kanop.api.model.DocSpaceRole;

public record DocSpaceMemberDto(UserSummaryDto user, DocSpaceRole role) {

    public static DocSpaceMemberDto of(DocSpaceMember member) {
        return new DocSpaceMemberDto(UserSummaryDto.of(member.getUser()), member.getRole());
    }
}
