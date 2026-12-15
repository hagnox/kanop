// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.ScmReleaseTag;
import org.tbounsiar.kanop.api.model.ScmType;

/** A Git tag linked to a release; url opens the tag on the forge (null when the forge sent no address). */
public record ReleaseTagDto(Long id, Long releaseId, String releaseName, String name, String sha, String url,
                            Long repositoryId, String repositoryPath, ScmType forge, Instant taggedAt) {

    public static ReleaseTagDto of(ScmReleaseTag tag) {
        return new ReleaseTagDto(tag.getId(), tag.getRelease().getId(), tag.getRelease().getName(), tag.getName(),
                tag.getSha(), tag.getUrl(), tag.getRepository().getId(), tag.getRepository().getFullPath(),
                tag.getRepository().getConnection().getType(), tag.getTaggedAt());
    }
}
