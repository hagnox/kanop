// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.DocSpace;

public interface DocSpaceRepository extends JpaRepository<DocSpace, Long> {

    boolean existsByPkey(String pkey);

    Optional<DocSpace> findByPkey(String pkey);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from DocSpace s where s.id = :id")
    Optional<DocSpace> findByIdForUpdate(@Param("id") Long id);

    @Query("select s from DocSpace s order by s.pkey")
    List<DocSpace> findAllByKey();
}
