// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/**
 * A documentation page of a project or of a documentation space (exactly one): Markdown body, optional parent
 * page of the same container, rank among its siblings. {@code currentVersion} is the number of the latest
 * {@link DocPageVersion}.
 */
@Entity
@Table(name = "doc_page")
@Getter
@Setter
public class DocPage extends BaseEntity {

    public static final int MAX_TITLE_LENGTH = 255;
    public static final int MAX_BODY_BYTES = 512 * 1024;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "project_id", updatable = false)
    private Project project;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "space_id", updatable = false)
    private DocSpace space;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_id")
    private DocPage parent;

    @Column(nullable = false, updatable = false)
    private int uid;

    @Column(nullable = false, name = "rank")
    private int rank;

    @Column(nullable = false, length = MAX_TITLE_LENGTH)
    private String title;

    @Column(nullable = false, columnDefinition = "text")
    private String body;

    @Column(name = "current_version", nullable = false)
    private int currentVersion;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by_id")
    private User createdBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "updated_by_id")
    private User updatedBy;

    public Long parentId() {
        return parent == null ? null : parent.getId();
    }

    public DocContainer container() {
        return project != null ? DocContainer.project(project.getId()) : DocContainer.space(space.getId());
    }

    /** The key of the project or space, the prefix of the page reference. */
    public String containerKey() {
        return project != null ? project.getPkey() : space.getPkey();
    }
}
