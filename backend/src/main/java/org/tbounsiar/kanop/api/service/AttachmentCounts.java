// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Collection;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.repository.ItemAttachmentRepository;
import org.tbounsiar.kanop.api.repository.ItemCount;

/** The number of attachments of each item of a list, in one query, for the attachmentCount of the item DTOs. */
@Component
@RequiredArgsConstructor
public class AttachmentCounts {

    private final ItemAttachmentRepository attachments;

    public Map<Long, Long> of(AttachmentTargetType type, Collection<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return attachments.countByTargets(type, ids).stream()
                .collect(Collectors.toMap(ItemCount::itemId, ItemCount::count));
    }
}
