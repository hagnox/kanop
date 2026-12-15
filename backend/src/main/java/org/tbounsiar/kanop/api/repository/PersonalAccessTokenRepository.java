// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.time.Instant;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.tbounsiar.kanop.api.model.PersonalAccessToken;

public interface PersonalAccessTokenRepository extends JpaRepository<PersonalAccessToken, Long> {

    Optional<PersonalAccessToken> findByJti(String jti);

    Optional<PersonalAccessToken> findByIdAndUserId(Long id, Long userId);

    List<PersonalAccessToken> findByUserIdOrderByCreatedAtDescIdDesc(Long userId);

    @Query("select count(t) from PersonalAccessToken t "
            + "where t.userId = :userId and t.revokedAt is null and t.expiresAt > :now")
    long countActive(@Param("userId") Long userId, @Param("now") Instant now);

    @Query("select t.scopes from PersonalAccessToken t where t.revokedAt is null and t.expiresAt > :now")
    List<String> findActiveScopes(@Param("now") Instant now);

    // Scopes are stored space separated: padded with spaces, a scope matches whole and never as a part of another.
    @Query("select count(t) from PersonalAccessToken t where t.revokedAt is null and t.expiresAt > :now"
            + " and concat(' ', t.scopes, ' ') like concat('% ', :scope, ' %')")
    long countActiveWithScope(@Param("scope") String scope, @Param("now") Instant now);

    // Scopes are stored space separated: compared whole, so a scope named like a part of another never matches.
    default long countActiveWithAnyScope(Collection<String> scopes, Instant now) {
        return findActiveScopes(now).stream()
                .filter(held -> Arrays.stream(held.split(" ")).anyMatch(scopes::contains))
                .count();
    }

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update PersonalAccessToken t set t.revokedAt = :now where t.userId = :userId and t.revokedAt is null")
    int revokeAll(@Param("userId") Long userId, @Param("now") Instant now);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update PersonalAccessToken t set t.lastUsedAt = :now "
            + "where t.id = :id and (t.lastUsedAt is null or t.lastUsedAt < :threshold)")
    int touch(@Param("id") Long id, @Param("now") Instant now, @Param("threshold") Instant threshold);
}
