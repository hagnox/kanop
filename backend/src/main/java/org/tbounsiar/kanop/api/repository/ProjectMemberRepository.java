// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectMember;
import java.util.Collection;
import java.util.List;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectMemberRepository extends JpaRepository<ProjectMember, Long> {

    @Query("select m from ProjectMember m join fetch m.user where m.project.id = :projectId")
    List<ProjectMember> findWithUserByProjectId(@Param("projectId") Long projectId);

    @Query("select m from ProjectMember m where m.user.id = :userId and m.project in :projects")
    List<ProjectMember> findByUserIdAndProjectIn(@Param("userId") Long userId,
                                                 @Param("projects") Collection<Project> projects);

    List<ProjectMember> findByProjectId(Long projectId);

    List<ProjectMember> findByUserId(Long userId);

    List<ProjectMember> findByProjectIdAndUserId(Long projectId, Long userId);

    List<ProjectMember> findByProjectIdAndRole(Long projectId, ProjectRole role);

    @Query("select m from ProjectMember m join fetch m.project join fetch m.user where m.source = :source")
    List<ProjectMember> findManagedBy(@Param("source") String source);

    @Query("select m from ProjectMember m join fetch m.project join fetch m.user "
            + "where m.source = :source and m.user.id = :userId")
    List<ProjectMember> findManagedBy(@Param("source") String source, @Param("userId") Long userId);

    @Query("select m from ProjectMember m join fetch m.user where m.project.id in :projectIds")
    List<ProjectMember> findWithUserByProjectIdIn(@Param("projectIds") Collection<Long> projectIds);

    List<ProjectMember> findByUserIdAndProjectTeamId(Long userId, Long teamId);

    // Merged roles of a user in a project: project rows (PO, SH), the team row (SM, TM), OWNER for the owner of the
    // project's team and PORTFOLIO_<role> for a member of the project's portfolio, in one round trip.
    @Query(value = """
            select m.role from project_member m where m.project_id = :projectId and m.user_id = :userId
            union all
            select tm.role from team_member tm join project p on p.team_id = tm.team_id
            where p.id = :projectId and tm.user_id = :userId
            union all
            select cast('OWNER' as varchar(32)) from project p join team t on t.id = p.team_id
            where p.id = :projectId and t.owner_id = :userId
            union all
            select cast(concat('PORTFOLIO_', pm.role) as varchar(32)) from portfolio_member pm
            join project p on p.portfolio_id = pm.portfolio_id where p.id = :projectId and pm.user_id = :userId
            """, nativeQuery = true)
    List<String> findRoleNames(@Param("projectId") Long projectId, @Param("userId") Long userId);

    // The users of the merged member view (project rows, team rows, owner of the team), as ids only: no row is
    // loaded into the session, so the project can still be removed in the same transaction.
    @Query(value = """
            select m.user_id from project_member m where m.project_id = :projectId
            union
            select tm.user_id from team_member tm join project p on p.team_id = tm.team_id where p.id = :projectId
            union
            select t.owner_id from project p join team t on t.id = p.team_id where p.id = :projectId
            union
            select pm.user_id from portfolio_member pm join project p on p.portfolio_id = pm.portfolio_id
            where p.id = :projectId
            """, nativeQuery = true)
    List<Long> findMemberUserIds(@Param("projectId") Long projectId);
}
