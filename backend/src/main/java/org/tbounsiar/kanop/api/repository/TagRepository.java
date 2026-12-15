// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.Tag;

public interface TagRepository extends JpaRepository<Tag, Long> {

    /** Global tags and the project's own, by name prefix (a {@code SearchPatterns.prefix} pattern). */
    @Query("select t from Tag t left join t.project p where (p is null or p.id = :projectId)"
            + " and t.nameKey like :prefix escape '\\' and (:archived = true or t.archived = false) order by t.nameKey")
    List<Tag> findAvailable(@Param("projectId") Long projectId, @Param("prefix") String prefix,
                            @Param("archived") boolean archived);

    @Query("select t from Tag t where t.project is null"
            + " and t.nameKey like :prefix escape '\\' and (:archived = true or t.archived = false) order by t.nameKey")
    List<Tag> findGlobal(@Param("prefix") String prefix, @Param("archived") boolean archived);

    @Query("select t from Tag t left join t.project p where (p is null or p.id = :projectId) and t.nameKey in :keys")
    List<Tag> findAvailableByKeys(@Param("projectId") Long projectId, @Param("keys") Collection<String> keys);

    @Query("select t from Tag t where t.project is null and t.nameKey in :keys")
    List<Tag> findGlobalByKeys(@Param("keys") Collection<String> keys);

    Optional<Tag> findByIdAndProjectId(Long id, Long projectId);

    Optional<Tag> findByIdAndProjectIsNull(Long id);

    /** Another global tag with this name; {@code id} is the tag being renamed, null on creation. */
    @Query("select count(t) > 0 from Tag t where t.project is null and t.nameKey = :nameKey"
            + " and (:id is null or t.id <> :id)")
    boolean globalNameTaken(@Param("nameKey") String nameKey, @Param("id") Long id);

    @Query("select count(t) > 0 from Tag t where t.project.id = :projectId and t.nameKey = :nameKey"
            + " and (:id is null or t.id <> :id)")
    boolean projectNameTaken(@Param("projectId") Long projectId, @Param("nameKey") String nameKey,
                             @Param("id") Long id);

    @Query("select count(distinct t.project.id) from Tag t where t.project is not null and t.nameKey = :nameKey")
    long countProjectsWithName(@Param("nameKey") String nameKey);
}
