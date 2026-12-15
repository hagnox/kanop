// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.time.Instant;
import org.tbounsiar.kanop.api.model.DevLink;
import org.tbounsiar.kanop.api.model.DevLinkKind;
import org.tbounsiar.kanop.api.model.DevLinkState;
import org.tbounsiar.kanop.api.model.ScmType;

/**
 * externalKey: commit sha, branch name, review or issue number. author is the Kanop user matched by a
 * verified email, null otherwise (authorName is then the only author information). verified is false
 * when the author is not a matched project member: anyone who can open a pull request or push to the
 * repository may have written the reference. For an ISSUE link (an imported issue) the author is the issue
 * author: verified only through a confirmed forge account of a member, since anyone may open an issue on a
 * public repository. ci is the CI result of the commit (for a review, of its head commit), null when no CI
 * reported on it.
 */
public record DevLinkDto(Long id, DevLinkKind kind, String externalKey, String title, String url,
                         DevLinkState state, String authorName, UserSummaryDto author, boolean verified,
                         Instant occurredAt, Long storyId, Long taskId, Long repositoryId, String repositoryPath,
                         ScmType forge, CiDto ci) {

    public static DevLinkDto of(DevLink link, CiDto ci) {
        return new DevLinkDto(link.getId(), link.getKind(), link.getExternalKey(), link.getTitle(), link.getUrl(),
                link.getState(), link.getAuthorName(), link.getAuthor() == null ? null : UserSummaryDto.of(link.getAuthor()),
                link.getAuthor() != null, link.getOccurredAt(), link.getStoryId(), link.getTaskId(),
                link.getRepository().getId(),
                link.getRepository().getFullPath(), link.getRepository().getConnection().getType(), ci);
    }
}
