// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.model.ScmType;

public record ScmRepositoryDto(Long id, Long connectionId, String connectionName, ScmType type, String fullPath,
                               String externalId, String defaultBranch, String webUrl, Instant createdAt,
                               IssueSyncDto issueSync) {

    public static ScmRepositoryDto of(ScmRepository repository) {
        return new ScmRepositoryDto(repository.getId(), repository.getConnection().getId(),
                repository.getConnection().getName(), repository.getConnection().getType(), repository.getFullPath(),
                repository.getExternalId(), repository.getDefaultBranch(), repository.getWebUrl(),
                repository.getCreatedAt(), repository.getIssueSyncBy() == null ? null
                        : new IssueSyncDto(UserSummaryDto.of(repository.getIssueSyncBy()), repository.getIssueSyncSince()));
    }

    /** The issue sync of the repository: who turned it on and when. */
    public record IssueSyncDto(UserSummaryDto by, Instant since) {
    }
}
