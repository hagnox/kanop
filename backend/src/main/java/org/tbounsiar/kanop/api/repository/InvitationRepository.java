// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.tbounsiar.kanop.api.model.Invitation;

public interface InvitationRepository extends JpaRepository<Invitation, Long> {

    @EntityGraph(attributePaths = "invitedBy")
    List<Invitation> findByProjectIdOrderByCreatedAtDesc(Long projectId);

    @EntityGraph(attributePaths = "invitedBy")
    List<Invitation> findByTeamIdOrderByCreatedAtDesc(Long teamId);

    @EntityGraph(attributePaths = "invitedBy")
    List<Invitation> findByPortfolioIdOrderByCreatedAtDesc(Long portfolioId);

    Optional<Invitation> findByPortfolioIdAndEmail(Long portfolioId, String email);

    Optional<Invitation> findByIdAndPortfolioId(Long id, Long portfolioId);

    Optional<Invitation> findByProjectIdAndEmail(Long projectId, String email);

    Optional<Invitation> findByTeamIdAndEmail(Long teamId, String email);

    Optional<Invitation> findByIdAndProjectId(Long id, Long projectId);

    Optional<Invitation> findByIdAndTeamId(Long id, Long teamId);

    Optional<Invitation> findByTokenHash(String tokenHash);

    List<Invitation> findByEmail(String email);
}
