// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

/**
 * A project page linked to a repository of its project and to path patterns (see DocCodePaths): a review
 * merged into the default branch that touches one of them flags the page to review.
 */
@Entity
@Table(name = "doc_page_code_link")
@Getter
@Setter
public class DocPageCodeLink extends BaseEntity {

    public static final int MAX_PATHS = 20;
    public static final int MAX_PATH_LENGTH = 500;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "page_id", nullable = false, updatable = false)
    private DocPage page;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "repository_id", nullable = false)
    private ScmRepository repository;

    @ElementCollection
    @CollectionTable(name = "doc_page_code_path", joinColumns = @JoinColumn(name = "link_id"))
    @OrderColumn(name = "position")
    @Column(name = "path", nullable = false, length = MAX_PATH_LENGTH)
    private List<String> paths = new ArrayList<>();

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "updated_by_id")
    private User updatedBy;
}
