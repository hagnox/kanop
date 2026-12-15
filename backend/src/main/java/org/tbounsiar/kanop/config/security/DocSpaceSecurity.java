// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.DocSpaceMember;
import org.tbounsiar.kanop.api.model.DocSpaceRole;
import org.tbounsiar.kanop.api.repository.DocSpaceMemberRepository;
import org.tbounsiar.kanop.api.repository.DocSpaceRepository;
import org.tbounsiar.kanop.api.service.DocSpaceService;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.token.TokenLimits;

/**
 * Rights in a documentation space, checked on every call from the membership rows (no cached role). Readers read,
 * writers also write the pages, managers also manage the members and the space; administrators do everything. A
 * personal access token limited to some projects reaches no space: a space is not one of its projects.
 */
@Component("docSpaceSecurity")
@RequiredArgsConstructor
public class DocSpaceSecurity {

    private final DocSpaceRepository spaceRepository;
    private final DocSpaceMemberRepository memberRepository;

    /** Reads the space, or 404 so that an outsider does not learn that it exists. */
    public boolean visible(Long spaceId) {
        if (!has(spaceId, DocSpaceRole.READER)) {
            throw DocSpaceService.notFound();
        }
        return true;
    }

    /** Reads the space, without the 404 of {@link #visible}: for the lists that leave unreadable spaces out. */
    public boolean canRead(Long spaceId) {
        return has(spaceId, DocSpaceRole.READER);
    }

    public boolean writable(Long spaceId) {
        return has(spaceId, DocSpaceRole.WRITER);
    }

    public boolean manageable(Long spaceId) {
        return has(spaceId, DocSpaceRole.MANAGER);
    }

    public boolean canCreate() {
        return principal().map(KanopPrincipal::admin).orElse(false);
    }

    /** The caller's role in the space, null for an administrator who is not a member. */
    public DocSpaceRole role(Long spaceId) {
        return principal().flatMap(principal -> memberRepository.findBySpaceIdAndUserId(spaceId, principal.id()))
                .map(DocSpaceMember::getRole).orElse(null);
    }

    private boolean has(Long spaceId, DocSpaceRole needed) {
        Optional<KanopPrincipal> principal = principal();
        if (principal.isEmpty() || spaceId == null || !spaceRepository.existsById(spaceId)) {
            return false;
        }
        if (principal.get().admin()) {
            return true;
        }
        DocSpaceRole role = role(spaceId);
        return role != null && role.includes(needed);
    }

    // Empty for a token limited to some projects: such a token acts as nobody here.
    private static Optional<KanopPrincipal> principal() {
        return TokenLimits.current().projectLimited() ? Optional.empty() : CurrentUser.get();
    }
}
