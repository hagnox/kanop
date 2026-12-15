// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.model.ItemAttachment;

/**
 * A file attached to a work item. contentType is the type read from the bytes; contentUrl downloads the file (it
 * carries the content version).
 */
public record ItemAttachmentDto(Long id, AttachmentTargetType targetType, Long targetId, String name,
                                String contentType, int size, Instant createdAt, UserSummaryDto createdBy,
                                String contentUrl) {

    public static ItemAttachmentDto of(ItemAttachment attachment) {
        return new ItemAttachmentDto(attachment.getId(), attachment.getTargetType(), attachment.getTargetId(),
                attachment.getName(), attachment.getContentType(), attachment.getSize(), attachment.getCreatedAt(),
                attachment.getCreatedBy() == null ? null : UserSummaryDto.of(attachment.getCreatedBy()),
                "/api/v1/projects/" + attachment.getProject().getId() + "/attachments/" + attachment.getId()
                        + "/content?v=" + ContentVersion.of(attachment.getSha256()));
    }
}
