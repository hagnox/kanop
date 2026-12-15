// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.ReleaseTagDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.DevLink;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.ScmReleaseTag;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.repository.ReleaseRepository;
import org.tbounsiar.kanop.api.repository.ScmReleaseTagRepository;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.scm.ScmEvent.TagEvent;

/**
 * Git tags linked to releases: a tag whose name matches the project's release tag pattern is linked to the
 * release named after the version. A tag naming no release is kept without one, at most
 * {@code kanop.scm.unmatched-tags-per-repository} per repository (the oldest received is dropped first), and is
 * linked when that release is created or renamed. Unlinking the repository deletes its tags (foreign key).
 * Only the tag is recorded; the commits it points to keep their links.
 */
@Service
@RequiredArgsConstructor
public class ReleaseTagService {

    public static final String VERSION = "{version}";

    private final ScmReleaseTagRepository tagRepository;
    private final ReleaseRepository releaseRepository;
    private final ScmSettingsService settingsService;
    private final KanopProperties properties;
    private final Clock clock;

    /** Tags of the project's releases (or of one release), newest release first. */
    @PreAuthorize("@security.visible(#projectId) and @security.isMember(#projectId)")
    @Transactional(readOnly = true)
    public List<ReleaseTagDto> list(Long projectId, Long releaseId) {
        if (releaseId == null) {
            return tagRepository.findForProject(projectId).stream().map(ReleaseTagDto::of).toList();
        }
        if (releaseRepository.findByIdAndProjectId(releaseId, projectId).isEmpty()) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.RELEASE_NOT_FOUND);
        }
        return tagRepository.findForRelease(releaseId).stream().map(ReleaseTagDto::of).toList();
    }

    // From the delivery worker, in its transaction (the webhook signature authenticated the forge).
    void record(ScmRepository repository, TagEvent tag) {
        if (tag.name() == null || tag.name().length() > DevLink.MAX_KEY_LENGTH) {
            return;
        }
        if (!tag.created()) {
            tagRepository.deleteByRepositoryAndName(repository.getId(), tag.name());
            return;
        }
        Long projectId = repository.getConnection().getProject().getId();
        Optional<Release> release = version(settingsService.releaseTagPattern(projectId), tag.name())
                .flatMap(version -> releaseRepository.findByProjectIdAndName(projectId, version));
        ScmReleaseTag linked = tagRepository.findByRepositoryIdAndName(repository.getId(), tag.name())
                .orElseGet(ScmReleaseTag::new);
        linked.setRelease(release.orElse(null));
        linked.setRepository(repository);
        linked.setName(tag.name());
        // A GitHub "create" event carries no commit: keep the one a push gave.
        if (tag.sha() != null) {
            linked.setSha(tag.sha());
        }
        if (tag.url() != null && tag.url().length() <= DevLink.MAX_URL_LENGTH) {
            linked.setUrl(tag.url());
        }
        linked.setTaggedAt(Instant.now(clock));
        tagRepository.save(linked);
        if (release.isEmpty()) {
            dropOldestUnmatched(repository.getId());
        }
    }

    // After a release is created or renamed, in its transaction: every tag of the project follows the release
    // names as they are now. A tag of the old name is kept without release, within the bound.
    void relink(Long projectId) {
        String pattern = settingsService.releaseTagPattern(projectId);
        Map<String, Release> releases = new HashMap<>();
        releaseRepository.findByProjectIdOrderByOrderNumber(projectId)
                .forEach(release -> releases.put(release.getName(), release));
        Set<Long> unmatchedIn = new HashSet<>();
        for (ScmReleaseTag tag : tagRepository.findAllOfProject(projectId)) {
            Release release = version(pattern, tag.getName()).map(releases::get).orElse(null);
            if (release != tag.getRelease()) {
                tag.setRelease(release);
            }
            if (release == null) {
                unmatchedIn.add(tag.getRepository().getId());
            }
        }
        tagRepository.flush();
        unmatchedIn.forEach(this::dropOldestUnmatched);
    }

    private void dropOldestUnmatched(Long repositoryId) {
        List<Long> unmatched = tagRepository.findUnmatchedIds(repositoryId);
        int kept = properties.scm().unmatchedTagsPerRepository();
        if (unmatched.size() > kept) {
            tagRepository.deleteAllByIdInBatch(unmatched.subList(kept, unmatched.size()));
        }
    }

    /** The version a tag names under the pattern, e.g. "1.2.0" for "v1.2.0" and "v{version}"; prefix case ignored. */
    static Optional<String> version(String pattern, String tagName) {
        int at = pattern.indexOf(VERSION);
        if (at < 0) {
            return Optional.empty();
        }
        Matcher matcher = Pattern.compile(Pattern.quote(pattern.substring(0, at)) + "(.+)"
                + Pattern.quote(pattern.substring(at + VERSION.length())), Pattern.CASE_INSENSITIVE)
                .matcher(tagName);
        return matcher.matches() ? Optional.of(matcher.group(1)) : Optional.empty();
    }
}
