// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.repository.DocAttachmentRepository;
import org.tbounsiar.kanop.api.repository.ItemAttachmentRepository;
import org.tbounsiar.kanop.config.LimitsProperties;

/**
 * The storage a project gives to attached files: its documentation attachments and the attachments of its work
 * items share one quota. A documentation space has the same quota for its own attachments. Callers check it under
 * the project (or space) lock, so two uploads cannot both take the last place.
 * On top of it, the files a user added, every project and space together, stay under KANOP_LIMIT_ATTACHMENTS_PER_USER:
 * creating projects is open to every user, so the project quota alone does not bound what one user stores. This
 * check takes no lock: two uploads of the same user at the same moment in two projects can both pass.
 */
@Component
@RequiredArgsConstructor
public class AttachmentQuota {

    public static final long MAX_PROJECT_BYTES = 500L * 1024 * 1024;

    private final DocAttachmentRepository docAttachments;
    private final ItemAttachmentRepository itemAttachments;
    private final LimitsProperties limits;

    public long used(DocContainer container) {
        return container.isSpace() ? docAttachments.totalSpaceSize(container.spaceId()) : used(container.projectId());
    }

    public long used(Long projectId) {
        return docAttachments.totalSize(projectId) + itemAttachments.totalSize(projectId);
    }

    /** The bytes charged to a user (files they uploaded or imported), documentation and work items, everywhere. */
    public long chargedTo(Long userId) {
        return docAttachments.totalSizeChargedTo(userId) + itemAttachments.totalSizeChargedTo(userId);
    }

    /**
     * Refuses with 409 {@code code} when {@code added} bytes would take the files of a user over their limit;
     * {@code used}: what the user's other files weigh.
     */
    public void requireUserRoom(long used, long added, Code code) {
        if (used + added > limits.attachmentsPerUser().toBytes()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, code,
                    "The files a user adds, in every project and space, must not exceed "
                            + limits.attachmentsPerUser().toMegabytes() + " MB");
        }
    }

    public static boolean exceeds(long used, long added) {
        return used + added > MAX_PROJECT_BYTES;
    }

    public static String limitText() {
        return MAX_PROJECT_BYTES / (1024 * 1024) + " MB";
    }
}
