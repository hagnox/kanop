// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.tbounsiar.kanop.api.model.ScmAccount;

public interface ScmAccountRepository extends JpaRepository<ScmAccount, Long> {

    List<ScmAccount> findByUserId(Long userId);

    Optional<ScmAccount> findByConnectionIdAndUserId(Long connectionId, Long userId);

    Optional<ScmAccount> findByConnectionIdAndExternalId(Long connectionId, String externalId);

    @EntityGraph(attributePaths = {"user", "confirmedBy"})
    List<ScmAccount> findByConnectionIdOrderByLoginAscIdAsc(Long connectionId);

    @EntityGraph(attributePaths = {"user", "confirmedBy"})
    Optional<ScmAccount> findByIdAndConnectionId(Long id, Long connectionId);

    @EntityGraph(attributePaths = "user")
    Optional<ScmAccount> findByConnectionIdAndExternalIdAndConfirmedAtIsNotNull(Long connectionId, String externalId);
}
