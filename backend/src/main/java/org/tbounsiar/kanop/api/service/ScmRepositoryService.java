// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.LinkRepositoryRequest;
import org.tbounsiar.kanop.api.dto.ScmRepositoryDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScmConnection;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.model.ScmType;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.scm.RepoInfo;
import org.tbounsiar.kanop.scm.ScmProviders;
import org.tbounsiar.kanop.scm.ScmSecretCipher;

/**
 * Repositories linked to a project. Linking reads the repository through the forge API, so a path
 * that does not exist or that the credential cannot see is refused; unlinking deletes its
 * development links.
 */
@Service
@RequiredArgsConstructor
public class ScmRepositoryService {

    private final ScmRepositoryRepository repositoryRepository;
    private final ScmConnectionService connectionService;
    private final ScmProviders providers;
    private final ScmSecretCipher cipher;
    private final PlanningSupport planning;
    private final ProjectApps projectApps;
    private final UserRepository userRepository;

    @PreAuthorize("@security.visible(#projectId) and @security.isMember(#projectId)")
    @Transactional(readOnly = true)
    public List<ScmRepositoryDto> list(Long projectId) {
        return repositoryRepository.findByProjectId(projectId).stream().map(ScmRepositoryDto::of).toList();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ScmRepositoryDto link(Long projectId, LinkRepositoryRequest request) {
        ScmConnection connection = connectionService.find(projectId, request.connectionId());
        requireNotLinked(connection, request.fullPath());
        RepoInfo info = providers.get(connection.getType()).repository(connection.getBaseUrl(),
                cipher.decrypt(connection.getApiCredentialEnc()), request.fullPath());
        String fullPath = info.fullPath() == null || info.fullPath().length() > ScmRepository.MAX_PATH_LENGTH
                ? request.fullPath() : info.fullPath();
        // The project lock is taken after the forge call so a slow forge never holds it.
        planning.lockProject(projectId);
        requireNotLinked(connection, fullPath);
        ScmRepository repository = new ScmRepository();
        repository.setConnection(connection);
        repository.setFullPath(fullPath);
        repository.setExternalId(limit(info.externalId(), 100));
        repository.setDefaultBranch(limit(info.defaultBranch(), 255));
        repository.setWebUrl(limit(info.webUrl(), 1000));
        return ScmRepositoryDto.of(repositoryRepository.save(repository));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public void unlink(Long projectId, Long id) {
        planning.lockProject(projectId);
        repositoryRepository.delete(find(projectId, id));
    }

    /**
     * Turns the issue sync of a repository on, as the caller: its issue events then act as the caller. Already on,
     * it stays with the user who turned it on.
     */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ScmRepositoryDto startIssueSync(Long projectId, Long id) {
        projectApps.requireActive(projectId, IssueSyncApp.ID);
        ScmRepository repository = find(projectId, id);
        ScmType type = repository.getConnection().getType();
        if (!providers.get(type).syncsIssues()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ISSUE_SYNC_UNSUPPORTED,
                    "Issue sync with " + type + " is not supported");
        }
        if (repository.getIssueSyncBy() == null) {
            repository.setIssueSyncBy(userRepository.getReferenceById(CurrentUser.id()));
            repository.setIssueSyncSince(Instant.now());
        }
        return ScmRepositoryDto.of(repository);
    }

    /** Turns the issue sync off, also while the app is off. */
    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ScmRepositoryDto stopIssueSync(Long projectId, Long id) {
        ScmRepository repository = find(projectId, id);
        repository.setIssueSyncBy(null);
        repository.setIssueSyncSince(null);
        return ScmRepositoryDto.of(repository);
    }

    private ScmRepository find(Long projectId, Long id) {
        return repositoryRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.SCM_REPOSITORY_NOT_FOUND));
    }

    private void requireNotLinked(ScmConnection connection, String fullPath) {
        if (repositoryRepository.findByConnectionIdAndFullPathIgnoreCase(connection.getId(), fullPath).isPresent()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SCM_REPOSITORY_ALREADY_LINKED);
        }
    }

    private static String limit(String value, int max) {
        return value == null || value.length() <= max ? value : null;
    }
}
