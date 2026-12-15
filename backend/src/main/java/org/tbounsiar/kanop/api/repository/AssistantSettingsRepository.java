// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.tbounsiar.kanop.api.model.AssistantSettings;

public interface AssistantSettingsRepository extends JpaRepository<AssistantSettings, Long> {

    Optional<AssistantSettings> findFirstByOrderByIdAsc();

    @Modifying
    @Query(value = """
            insert into assistant_settings (version, created_at, updated_at, enabled, usage_unit, usage_period, usage_count)
            select 0, current_timestamp, current_timestamp, false, 'REQUESTS', 'MONTH', 0
            where not exists (select 1 from assistant_settings)""", nativeQuery = true)
    void insertIfMissing();

    // Every change goes through the single row locked: concurrent usage counts and settings edits never lose one.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from AssistantSettings s")
    Optional<AssistantSettings> findLocked();
}
