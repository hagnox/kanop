// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.tbounsiar.kanop.api.model.ScmCiStatus;

public interface ScmCiStatusRepository extends JpaRepository<ScmCiStatus, Long> {

    Optional<ScmCiStatus> findByRepositoryIdAndShaAndSource(Long repositoryId, String sha, String source);

    long countByRepositoryIdAndSha(Long repositoryId, String sha);

    List<ScmCiStatus> findByRepositoryIdInAndShaIn(Collection<Long> repositoryIds, Collection<String> shas);
}
