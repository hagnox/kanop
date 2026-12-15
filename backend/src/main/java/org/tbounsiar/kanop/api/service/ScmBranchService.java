// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.dto.CreateBranchesRequest;
import org.tbounsiar.kanop.api.dto.StoryBranchDto;
import org.tbounsiar.kanop.api.dto.StoryBranchDto.Status;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScmRepository;
import org.tbounsiar.kanop.api.model.ScmType;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.repository.ScmRepositoryRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;
import org.tbounsiar.kanop.api.repository.TaskRepository;
import org.tbounsiar.kanop.api.service.DevLinkRecorder.RecordedBranch;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.scm.RepoInfo;
import org.tbounsiar.kanop.scm.ScmProvider;
import org.tbounsiar.kanop.scm.ScmProviders;
import org.tbounsiar.kanop.scm.ScmSecretCipher;

/**
 * "Create branches" on a story: one branch named from the project branch template in each chosen
 * repository, from its default branch. Forge calls run outside any transaction (a slow forge holds
 * no lock); a branch that already exists is reported EXISTS, so the call is idempotent. Created and
 * existing branches are recorded as BRANCH development links of the story at once.
 */
@Service
public class ScmBranchService {

    private final StoryRepository storyRepository;
    private final TaskRepository taskRepository;
    private final ScmRepositoryRepository repositoryRepository;
    private final ScmSettingsService settingsService;
    private final ScmProviders providers;
    private final ScmSecretCipher cipher;
    private final DevLinkRecorder recorder;
    private final AutomaticTransitions transitions;
    private final TransactionTemplate readOnly;

    public ScmBranchService(StoryRepository storyRepository, TaskRepository taskRepository,
                            ScmRepositoryRepository repositoryRepository, ScmSettingsService settingsService,
                            ScmProviders providers, ScmSecretCipher cipher, DevLinkRecorder recorder,
                            AutomaticTransitions transitions, PlatformTransactionManager transactions) {
        this.storyRepository = storyRepository;
        this.taskRepository = taskRepository;
        this.repositoryRepository = repositoryRepository;
        this.settingsService = settingsService;
        this.providers = providers;
        this.cipher = cipher;
        this.recorder = recorder;
        this.transitions = transitions;
        this.readOnly = new TransactionTemplate(transactions);
        this.readOnly.setReadOnly(true);
    }

    private record Target(Long repositoryId, String fullPath, ScmType type, String baseUrl, String credential,
                          String defaultBranch, String webUrl) {

        @Override
        public String toString() {
            return "Target[" + repositoryId + ", " + fullPath + "]";
        }
    }

    private record Plan(String branch, List<Target> targets) {
    }

    @PreAuthorize("@security.visible(#projectId) and @security.projectWritable(#projectId)")
    public List<StoryBranchDto> createStoryBranches(Long projectId, Long storyId, CreateBranchesRequest request) {
        Plan plan = readOnly.execute(status -> plan(projectId, storyId, request));
        List<StoryBranchDto> results = plan.targets().stream().map(target -> create(plan.branch(), target)).toList();
        List<RecordedBranch> recorded = results.stream().filter(result -> result.status() != Status.FAILED)
                .map(result -> new RecordedBranch(result.repositoryId(), result.url(),
                        result.status() == Status.CREATED))
                .toList();
        if (!recorded.isEmpty()) {
            transitions.apply(recorder.recordBranches(storyId, plan.branch(), recorded, CurrentUser.id()));
        }
        return results;
    }

    private Plan plan(Long projectId, Long storyId, CreateBranchesRequest request) {
        Story story = storyRepository.findByIdAndProjectId(storyId, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.STORY_NOT_FOUND));
        String branch = settingsService.branchName(projectId, story.getUid(), story.getName());
        List<ScmRepository> linked = repositoryRepository.findByProjectId(projectId);
        Set<Long> chosen = chosen(storyId, request, linked);
        List<Target> targets = linked.stream().filter(repository -> chosen.contains(repository.getId()))
                .map(repository -> new Target(repository.getId(), repository.getFullPath(),
                        repository.getConnection().getType(), repository.getConnection().getBaseUrl(),
                        cipher.decrypt(repository.getConnection().getApiCredentialEnc()),
                        repository.getDefaultBranch(), repository.getWebUrl()))
                .toList();
        if (targets.isEmpty()) {
            throw new ApiRuntimeException(HttpStatus.UNPROCESSABLE_CONTENT, Code.SCM_NO_REPOSITORY,
                    "No repository is linked to the project");
        }
        return new Plan(branch, targets);
    }

    private Set<Long> chosen(Long storyId, CreateBranchesRequest request, List<ScmRepository> linked) {
        Set<Long> all = new HashSet<>(linked.stream().map(ScmRepository::getId).toList());
        if (request != null && request.repositoryIds() != null && !request.repositoryIds().isEmpty()) {
            Set<Long> requested = new HashSet<>(request.repositoryIds());
            if (!all.containsAll(requested)) {
                throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.SCM_REPOSITORY_NOT_FOUND);
            }
            return requested;
        }
        Set<Long> fromTasks = new HashSet<>(taskRepository.findRepositoryIdsByStory(storyId));
        fromTasks.retainAll(all);
        return fromTasks.isEmpty() ? all : fromTasks;
    }

    private StoryBranchDto create(String branch, Target target) {
        ScmProvider provider = providers.get(target.type());
        try {
            String from = target.defaultBranch();
            String webUrl = target.webUrl();
            if (from == null) {
                RepoInfo info = provider.repository(target.baseUrl(), target.credential(), target.fullPath());
                from = info.defaultBranch();
                webUrl = webUrl == null ? info.webUrl() : webUrl;
            }
            if (from == null) {
                throw new ApiRuntimeException(HttpStatus.BAD_GATEWAY, Code.SCM_FORGE_UNAVAILABLE,
                        "The forge did not give the default branch");
            }
            boolean created = provider.createBranch(target.baseUrl(), target.credential(), target.fullPath(), branch,
                    from);
            return new StoryBranchDto(target.repositoryId(), target.fullPath(), branch,
                    provider.branchUrl(webUrl, branch), created ? Status.CREATED : Status.EXISTS, null);
        } catch (ApiRuntimeException exception) {
            return new StoryBranchDto(target.repositoryId(), target.fullPath(), branch, null, Status.FAILED,
                    exception.getCode().name());
        }
    }
}
