// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.DocSpaceMember;
import org.tbounsiar.kanop.api.model.DocSpaceRole;

public interface DocSpaceMemberRepository extends JpaRepository<DocSpaceMember, Long> {

    Optional<DocSpaceMember> findBySpaceIdAndUserId(Long spaceId, Long userId);

    List<DocSpaceMember> findBySpaceId(Long spaceId);

    @Query("""
            select m from DocSpaceMember m join fetch m.user u where m.space.id = :spaceId
            order by u.username
            """)
    List<DocSpaceMember> findWithUserBySpaceId(@Param("spaceId") Long spaceId);

    @Query("select m from DocSpaceMember m join fetch m.space s where m.user.id = :userId order by s.pkey")
    List<DocSpaceMember> findWithSpaceByUserId(@Param("userId") Long userId);

    @Query("select m.space.id from DocSpaceMember m where m.user.id = :userId")
    Set<Long> findSpaceIds(@Param("userId") Long userId);

    @Query("select m.space.id from DocSpaceMember m where m.user.id = :userId and m.role = :role")
    Set<Long> findSpaceIdsByRole(@Param("userId") Long userId, @Param("role") DocSpaceRole role);

    long countBySpaceIdAndRole(Long spaceId, DocSpaceRole role);
}
