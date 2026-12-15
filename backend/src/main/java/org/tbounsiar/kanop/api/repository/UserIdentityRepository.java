// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import org.tbounsiar.kanop.api.model.UserIdentity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserIdentityRepository extends JpaRepository<UserIdentity, Long> {

    Optional<UserIdentity> findByIssuerAndSubject(String issuer, String subject);

    List<UserIdentity> findByUserIdOrderByCreatedAtAscIdAsc(Long userId);

    Optional<UserIdentity> findByIdAndUserId(Long id, Long userId);

    long countByUserId(Long userId);

    @EntityGraph(attributePaths = "user")
    List<UserIdentity> findByAssertedEmail(String assertedEmail);
}
