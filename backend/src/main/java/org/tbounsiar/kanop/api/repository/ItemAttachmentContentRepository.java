// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.ItemAttachmentContent;

public interface ItemAttachmentContentRepository extends JpaRepository<ItemAttachmentContent, Long> {

    // The bytes alone, not a managed entity: an export reads every file of a project in one transaction and must
    // not keep them all in the persistence context.
    @Query("select c.content from ItemAttachmentContent c where c.attachmentId = :id")
    Optional<byte[]> findBytes(@Param("id") Long id);
}
