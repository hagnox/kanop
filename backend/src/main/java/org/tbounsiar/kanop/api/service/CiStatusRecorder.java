// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.tbounsiar.kanop.api.dto.CiDto;
import org.tbounsiar.kanop.api.model.DevLink;
import org.tbounsiar.kanop.api.model.DevLinkKind;
import org.tbounsiar.kanop.api.model.ScmCiStatus;
import org.tbounsiar.kanop.api.repository.DevLinkRepository;
import org.tbounsiar.kanop.api.repository.ScmCiStatusRepository;
import org.tbounsiar.kanop.scm.ScmEvent.CiEvent;

/**
 * CI results of commits: kept per source from the forge events (no caller identity, the webhook signature
 * authenticated the forge), and summed up per link for reading.
 */
@Service
@RequiredArgsConstructor
public class CiStatusRecorder {

    // A forge or a CI naming endless contexts for one commit must not fill the table.
    static final int MAX_SOURCES_PER_COMMIT = 50;

    private static final Comparator<ScmCiStatus> WORST_FIRST = Comparator
            .comparing(ScmCiStatus::getStatus)
            .thenComparing(status -> status.getUrl() == null);

    private final ScmCiStatusRepository statusRepository;
    private final DevLinkRepository linkRepository;

    /** The commit a link shows the CI of: its own for a commit, the head commit for a review. */
    public record CommitKey(Long repositoryId, String sha) {

        static CommitKey of(DevLink link) {
            String sha = switch (link.getKind()) {
                case COMMIT -> link.getExternalKey();
                case REVIEW -> link.getHeadSha();
                case BRANCH, ISSUE -> null;
            };
            return sha == null ? null : new CommitKey(link.getRepository().getId(), sha);
        }
    }

    // Called in the delivery transaction. Only commits a link refers to are kept, so a busy repository stores
    // nothing for the commits nobody referenced.
    void record(Long repositoryId, CiEvent event) {
        String sha = event.sha();
        if (!linkRepository.existsByRepositoryIdAndKindAndExternalKey(repositoryId, DevLinkKind.COMMIT, sha)
                && !linkRepository.existsByRepositoryIdAndHeadSha(repositoryId, sha)) {
            return;
        }
        ScmCiStatus status = statusRepository.findByRepositoryIdAndShaAndSource(repositoryId, sha, event.source())
                .orElse(null);
        if (status == null) {
            if (statusRepository.countByRepositoryIdAndSha(repositoryId, sha) >= MAX_SOURCES_PER_COMMIT) {
                return;
            }
            status = new ScmCiStatus();
            status.setRepositoryId(repositoryId);
            status.setSha(sha);
            status.setSource(event.source());
        } else if (older(event, status)) {
            return;
        }
        status.setStatus(event.status());
        status.setUrl(event.url() == null || event.url().length() > DevLink.MAX_URL_LENGTH ? null : event.url());
        status.setRunId(event.runId());
        status.setReportedAt(event.reportedAt());
        statusRepository.save(status);
    }

    // A later pipeline, else a later report time, wins; without either the last delivery processed wins.
    private static boolean older(CiEvent event, ScmCiStatus stored) {
        if (event.runId() != null && stored.getRunId() != null) {
            if (event.runId() >= stored.getRunId()) {
                return false;
            }
            // A commit status id is only the forge's sequence: a lower id reported later still wins, so one huge
            // id cannot freeze its context. Pipelines and workflow runs keep the run order.
            return !(event.source().startsWith("status:") && event.reportedAt() != null
                    && stored.getReportedAt() != null && event.reportedAt().isAfter(stored.getReportedAt()));
        }
        return event.reportedAt() != null && stored.getReportedAt() != null
                && event.reportedAt().isBefore(stored.getReportedAt());
    }

    /** The worst result per commit of the links (FAILED, then RUNNING, PENDING, CANCELLED, SUCCESS). */
    Map<CommitKey, CiDto> summaries(Collection<DevLink> links) {
        List<CommitKey> keys = links.stream().map(CommitKey::of).filter(Objects::nonNull).distinct().toList();
        if (keys.isEmpty()) {
            return Map.of();
        }
        return statusRepository.findByRepositoryIdInAndShaIn(
                        keys.stream().map(CommitKey::repositoryId).collect(Collectors.toSet()),
                        keys.stream().map(CommitKey::sha).collect(Collectors.toSet()))
                .stream()
                .collect(Collectors.groupingBy(status -> new CommitKey(status.getRepositoryId(), status.getSha()),
                        Collectors.collectingAndThen(Collectors.minBy(WORST_FIRST),
                                worst -> worst.map(status -> new CiDto(status.getStatus(), status.getUrl()))
                                        .orElseThrow())));
    }
}
