// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.TeamMember;

public interface TeamMemberRepository extends JpaRepository<TeamMember, Long> {

    Optional<TeamMember> findByTeamIdAndUserId(Long teamId, Long userId);

    List<TeamMember> findByTeamId(Long teamId);

    @Query("select m from TeamMember m join fetch m.user where m.team.id in :teamIds")
    List<TeamMember> findWithUserByTeamIdIn(@Param("teamIds") Collection<Long> teamIds);

    @Query("select m from TeamMember m where m.user.id = :userId and m.team.id in :teamIds")
    List<TeamMember> findByUserIdAndTeamIdIn(@Param("userId") Long userId,
                                             @Param("teamIds") Collection<Long> teamIds);

    @Query("select m from TeamMember m join fetch m.user where m.team.id = :teamId and m.source = :source"
            + " order by m.user.id")
    List<TeamMember> findWithUserByTeamIdAndSource(@Param("teamId") Long teamId, @Param("source") String source);

    @Query("select m from TeamMember m join fetch m.team join fetch m.user where m.source = :source")
    List<TeamMember> findManagedBy(@Param("source") String source);

    @Query("select m from TeamMember m join fetch m.team join fetch m.user "
            + "where m.source = :source and m.user.id = :userId")
    List<TeamMember> findManagedBy(@Param("source") String source, @Param("userId") Long userId);
}
