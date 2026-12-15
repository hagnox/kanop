// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.ScmReleaseTag;

public interface ScmReleaseTagRepository extends JpaRepository<ScmReleaseTag, Long> {

    Optional<ScmReleaseTag> findByRepositoryIdAndName(Long repositoryId, String name);

    @Modifying
    @Query("delete from ScmReleaseTag t where t.repository.id = :repositoryId and t.name = :name")
    int deleteByRepositoryAndName(@Param("repositoryId") Long repositoryId, @Param("name") String name);

    @Query("select t from ScmReleaseTag t left join fetch t.release where t.repository.connection.project.id = :projectId")
    List<ScmReleaseTag> findAllOfProject(@Param("projectId") Long projectId);

    // Newest first: the ids past the bound are the oldest unmatched tags.
    @Query("select t.id from ScmReleaseTag t where t.repository.id = :repositoryId and t.release is null "
            + "order by t.taggedAt desc, t.id desc")
    List<Long> findUnmatchedIds(@Param("repositoryId") Long repositoryId);

    @Query("select t from ScmReleaseTag t join fetch t.release rl join fetch t.repository r join fetch r.connection "
            + "where rl.project.id = :projectId order by rl.orderNumber desc, t.taggedAt desc, t.id desc")
    List<ScmReleaseTag> findForProject(@Param("projectId") Long projectId);

    @Query("select t from ScmReleaseTag t join fetch t.release rl join fetch t.repository r join fetch r.connection "
            + "where rl.id = :releaseId order by t.taggedAt desc, t.id desc")
    List<ScmReleaseTag> findForRelease(@Param("releaseId") Long releaseId);
}
