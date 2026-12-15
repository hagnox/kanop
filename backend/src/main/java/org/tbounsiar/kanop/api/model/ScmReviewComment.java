// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/** Marks a review Kanop commented on, so the comment is posted at most once per review. */
@Entity
@Table(name = "scm_review_comment")
@Getter
@Setter
public class ScmReviewComment extends BaseEntity {

    @Column(name = "repository_id", nullable = false)
    private Long repositoryId;

    @Column(name = "review_number", nullable = false)
    private long reviewNumber;
}
