// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/**
 * A file attached to a documentation page. The bytes are in {@link DocAttachmentContent}; {@code sha256} is the
 * hex digest of them, {@code size} their length and {@code contentType} the type read from them.
 */
@Entity
@Table(name = "doc_attachment")
@Getter
@Setter
public class DocAttachment extends BaseEntity {

    public static final int MAX_NAME_LENGTH = 255;

    // The container of its page: a project or a documentation space.
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "project_id", updatable = false)
    private Project project;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "space_id", updatable = false)
    private DocSpace space;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "page_id", nullable = false, updatable = false)
    private DocPage page;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16, updatable = false)
    private DocAttachmentKind kind;

    @Column(nullable = false, length = MAX_NAME_LENGTH)
    private String name;

    @Column(name = "content_type", nullable = false, length = 32)
    private String contentType;

    @Column(nullable = false)
    private int size;

    @Column(nullable = false, length = 64)
    private String sha256;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by_id")
    private User createdBy;

    /** Whose storage the file counts against (limit per user): the uploader, or the importer of its project. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "charged_to_id")
    private User chargedTo;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "updated_by_id")
    private User updatedBy;
}
