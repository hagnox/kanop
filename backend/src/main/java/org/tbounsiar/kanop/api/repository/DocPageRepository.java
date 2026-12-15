// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.DocContainer;
import org.tbounsiar.kanop.api.model.DocPage;

/** Pages of a container: each query exists for a project and for a space, the default method picks one. */
public interface DocPageRepository extends JpaRepository<DocPage, Long> {

    Optional<DocPage> findByIdAndProjectId(Long id, Long projectId);

    Optional<DocPage> findByIdAndSpaceId(Long id, Long spaceId);

    default Optional<DocPage> find(DocContainer container, Long id) {
        return container.isSpace() ? findByIdAndSpaceId(id, container.spaceId())
                : findByIdAndProjectId(id, container.projectId());
    }

    // The tree without the bodies: up to 512 KiB each.
    @Query("""
            select new org.tbounsiar.kanop.api.repository.DocPageNode(p.id, p.uid, p.parent.id, p.rank, p.title,
                p.updatedAt, p.updatedBy.id)
            from DocPage p
            where p.project.id = :projectId
            order by p.parent.id nulls first, p.rank, p.id
            """)
    List<DocPageNode> findNodes(@Param("projectId") Long projectId);

    @Query("""
            select new org.tbounsiar.kanop.api.repository.DocPageNode(p.id, p.uid, p.parent.id, p.rank, p.title,
                p.updatedAt, p.updatedBy.id)
            from DocPage p
            where p.space.id = :spaceId
            order by p.parent.id nulls first, p.rank, p.id
            """)
    List<DocPageNode> findSpaceNodes(@Param("spaceId") Long spaceId);

    default List<DocPageNode> findNodes(DocContainer container) {
        return container.isSpace() ? findSpaceNodes(container.spaceId()) : findNodes(container.projectId());
    }

    @Query("select p from DocPage p where p.project.id = :projectId and p.parent is null order by p.rank, p.id")
    List<DocPage> findRoots(@Param("projectId") Long projectId);

    @Query("select p from DocPage p where p.space.id = :spaceId and p.parent is null order by p.rank, p.id")
    List<DocPage> findSpaceRoots(@Param("spaceId") Long spaceId);

    default List<DocPage> findRoots(DocContainer container) {
        return container.isSpace() ? findSpaceRoots(container.spaceId()) : findRoots(container.projectId());
    }

    @Query("select p from DocPage p where p.parent.id = :parentId order by p.rank, p.id")
    List<DocPage> findChildren(@Param("parentId") Long parentId);

    @Query("select max(p.uid) from DocPage p where p.project.id = :projectId")
    Optional<Integer> findMaxUid(@Param("projectId") Long projectId);

    @Query("select max(p.uid) from DocPage p where p.space.id = :spaceId")
    Optional<Integer> findSpaceMaxUid(@Param("spaceId") Long spaceId);

    @Query("select count(p) from DocPage p where p.project.id = :projectId")
    long countInProject(@Param("projectId") Long projectId);

    @Query("select count(p) from DocPage p where p.space.id = :spaceId")
    long countInSpace(@Param("spaceId") Long spaceId);

    default long count(DocContainer container) {
        return container.isSpace() ? countInSpace(container.spaceId()) : countInProject(container.projectId());
    }

    default Optional<Integer> findMaxUid(DocContainer container) {
        return container.isSpace() ? findSpaceMaxUid(container.spaceId()) : findMaxUid(container.projectId());
    }
}
