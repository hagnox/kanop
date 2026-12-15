// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.tbounsiar.kanop.api.model.ScmReviewComment;

public interface ScmReviewCommentRepository extends JpaRepository<ScmReviewComment, Long> {

    boolean existsByRepositoryIdAndReviewNumber(Long repositoryId, long reviewNumber);
}
