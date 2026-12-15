// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.tbounsiar.kanop.api.model.SavedFilter;

public interface SavedFilterRepository extends JpaRepository<SavedFilter, Long> {

    /** The filters a member sees: the shared ones and their own. */
    @Query("select f from SavedFilter f where f.project.id = :projectId and (f.shared = true or f.owner.id = :userId)"
            + " order by lower(f.name), f.id")
    List<SavedFilter> findVisible(Long projectId, Long userId);

    Optional<SavedFilter> findByIdAndProjectId(Long id, Long projectId);
}
