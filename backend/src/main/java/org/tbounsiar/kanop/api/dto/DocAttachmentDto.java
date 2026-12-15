// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.DocAttachment;
import org.tbounsiar.kanop.api.model.DocAttachmentKind;

/**
 * A file attached to a page. contentType is the type read from the bytes; contentUrl carries the content version,
 * so it changes when the file is replaced.
 */
public record DocAttachmentDto(Long id, Long pageId, DocAttachmentKind kind, String name, String contentType,
                               int size, Instant updatedAt, UserSummaryDto updatedBy, String contentUrl) {

    public static DocAttachmentDto of(DocAttachment attachment) {
        return new DocAttachmentDto(attachment.getId(), attachment.getPage().getId(), attachment.getKind(),
                attachment.getName(), attachment.getContentType(), attachment.getSize(), attachment.getUpdatedAt(),
                attachment.getUpdatedBy() == null ? null : UserSummaryDto.of(attachment.getUpdatedBy()),
                containerPath(attachment) + "/attachments/" + attachment.getId() + "/content?v="
                        + ContentVersion.of(attachment.getSha256()));
    }

    private static String containerPath(DocAttachment attachment) {
        return attachment.getSpace() != null ? "/api/v1/doc-spaces/" + attachment.getSpace().getId()
                : "/api/v1/projects/" + attachment.getProject().getId() + "/docs";
    }
}
