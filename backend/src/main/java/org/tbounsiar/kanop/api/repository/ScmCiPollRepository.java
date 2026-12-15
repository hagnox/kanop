// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.ScmCiPoll;
import org.tbounsiar.kanop.api.model.ScmType;

public interface ScmCiPollRepository extends JpaRepository<ScmCiPoll, Long> {

    /** A commit to poll: a repository and a sha. */
    record Candidate(Long repositoryId, String sha) {
    }

    // Commits of active projects on the polled forges, linked (by Kanop's clock, not the forge's commit date)
    // since `since`, not known to the poller yet. Keys outside the sha length are never polled.
    @Query("select distinct new org.tbounsiar.kanop.api.repository.ScmCiPollRepository$Candidate(r.id, l.externalKey) "
            + "from DevLink l join l.repository r join r.connection c, Project p "
            + "where p.id = l.projectId and p.archived = false and c.type in :types "
            + "and l.kind = org.tbounsiar.kanop.api.model.DevLinkKind.COMMIT and l.createdAt >= :since "
            + "and length(l.externalKey) between 7 and 64 "
            + "and not exists (select q.id from ScmCiPoll q where q.repositoryId = r.id and q.sha = l.externalKey)")
    List<Candidate> findNewCommits(@Param("types") Collection<ScmType> types, @Param("since") Instant since,
                                   Limit limit);

    // Head commits of reviews: the head is set when a review event is applied, so the link's update time.
    @Query("select distinct new org.tbounsiar.kanop.api.repository.ScmCiPollRepository$Candidate(r.id, l.headSha) "
            + "from DevLink l join l.repository r join r.connection c, Project p "
            + "where p.id = l.projectId and p.archived = false and c.type in :types "
            + "and l.kind = org.tbounsiar.kanop.api.model.DevLinkKind.REVIEW and l.headSha is not null "
            + "and l.updatedAt >= :since and length(l.headSha) between 7 and 64 "
            + "and not exists (select q.id from ScmCiPoll q where q.repositoryId = r.id and q.sha = l.headSha)")
    List<Candidate> findNewReviewHeads(@Param("types") Collection<ScmType> types, @Param("since") Instant since,
                                       Limit limit);

    long countByRepositoryId(Long repositoryId);

    @Query("select q.id from ScmCiPoll q where q.finished = false and q.nextPollAt <= :now and q.enrolledAt >= :since "
            + "order by q.nextPollAt, q.id")
    List<Long> findDue(@Param("now") Instant now, @Param("since") Instant since, Limit limit);

    // The claim also books the next read, so another node, or a crash during the forge call, never reads it
    // again before the back-off.
    @Modifying
    @Query("update ScmCiPoll q set q.attempts = q.attempts + 1, q.nextPollAt = :next, q.version = q.version + 1 "
            + "where q.id = :id and q.finished = false and q.nextPollAt <= :now")
    int claim(@Param("id") Long id, @Param("now") Instant now, @Param("next") Instant next);

    @Modifying
    @Query("delete from ScmCiPoll q where q.enrolledAt < :before")
    int deleteEnrolledBefore(@Param("before") Instant before);
}
