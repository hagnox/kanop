// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;

@Service
public class ProjectGuardService {

    @PreAuthorize("@security.canRead(#projectId)")
    public void read(Long projectId) {
    }

    @PreAuthorize("@security.isMember(#projectId)")
    public void member(Long projectId) {
    }

    @PreAuthorize("@security.inTeam(#projectId)")
    public void team(Long projectId) {
    }

    @PreAuthorize("@security.isProductOwner(#projectId)")
    public void po(Long projectId) {
    }

    @PreAuthorize("@security.isScrumMaster(#projectId)")
    public void sm(Long projectId) {
    }

    @PreAuthorize("@security.isPoOrSm(#projectId)")
    public void poSm(Long projectId) {
    }

    @PreAuthorize("@security.poWritable(#projectId)")
    public void poWritable(Long projectId) {
    }

    @PreAuthorize("@security.canEdit(#projectId, 'PROJECT')")
    public void project(Long projectId) {
    }
}
