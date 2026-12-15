// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.ScmImportedIssue;

public interface ScmImportedIssueRepository extends JpaRepository<ScmImportedIssue, Long> {

    @Query("select i from ScmImportedIssue i join fetch i.story where i.repository.id = :repositoryId "
            + "and i.issueNumber in :numbers")
    List<ScmImportedIssue> findByRepositoryAndNumbers(@Param("repositoryId") Long repositoryId,
                                                      @Param("numbers") Collection<Long> numbers);

    @Query("select i from ScmImportedIssue i join fetch i.repository r join fetch r.connection "
            + "left join fetch r.issueSyncBy where i.story.id = :storyId")
    List<ScmImportedIssue> findByStoryId(@Param("storyId") Long storyId);
}
