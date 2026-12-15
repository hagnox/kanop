// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.ScmRulesDto;
import org.tbounsiar.kanop.api.dto.ScmRulesRequest;
import org.tbounsiar.kanop.api.dto.ScmSettingsDto;
import org.tbounsiar.kanop.api.dto.ScmSettingsRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ProjectScmSettings;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.ProjectScmSettingsRepository;

/**
 * Reference format of a project (prefix, story and task patterns, closing keywords), branch template,
 * review comments and automatic transition rules, managed by PO/SM. The rules belong to the forge automation app:
 * they are read at any time, written only while the app is active, and kept while it is off.
 */
@Service
@RequiredArgsConstructor
public class ScmSettingsService {

    private final ProjectScmSettingsRepository settingsRepository;
    private final ProjectRepository projectRepository;
    private final PlanningSupport planning;
    private final ProjectTypeGuard projectType;
    private final ProjectApps projectApps;

    @PreAuthorize("@security.visible(#projectId) and @security.isPoOrSm(#projectId)")
    @Transactional(readOnly = true)
    public ScmSettingsDto get(Long projectId) {
        return toDto(current(projectId), pkey(projectId));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ScmSettingsDto update(Long projectId, ScmSettingsRequest request) {
        String pkey = planning.lockProject(projectId).getPkey();
        String prefix = request.prefix() == null || request.prefix().isBlank() ? null : request.prefix().strip();
        String storyPattern = request.storyPattern().strip();
        String taskPattern = request.taskPattern().strip();
        try {
            ReferenceParser.of(prefix == null ? pkey : prefix, storyPattern, taskPattern);
        } catch (IllegalArgumentException exception) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_REFERENCE_PATTERN,
                    exception.getMessage());
        }
        ProjectScmSettings settings = stored(projectId);
        settings.setReferencePrefix(prefix);
        settings.setStoryPattern(storyPattern);
        settings.setTaskPattern(taskPattern);
        if (request.branchTemplate() != null) {
            String branchTemplate = request.branchTemplate().strip();
            try {
                BranchNamer.of(branchTemplate);
            } catch (IllegalArgumentException exception) {
                throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.INVALID_BRANCH_TEMPLATE,
                        exception.getMessage());
            }
            settings.setBranchTemplate(branchTemplate);
        }
        if (request.commentOnReviews() != null) {
            settings.setCommentOnReviews(request.commentOnReviews());
        }
        if (request.releaseTagPattern() != null) {
            settings.setReleaseTagPattern(request.releaseTagPattern().strip());
        }
        LinkedHashSet<String> keywords = new LinkedHashSet<>();
        request.closingKeywords().forEach(keyword -> keywords.add(keyword.strip().toLowerCase(Locale.ROOT)));
        settings.setClosingKeywords(String.join(",", keywords));
        settingsRepository.save(settings);
        return toDto(settings, pkey);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.isPoOrSm(#projectId)")
    @Transactional(readOnly = true)
    public ScmRulesDto rules(Long projectId) {
        return rulesOf(current(projectId));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ScmRulesDto updateRules(Long projectId, ScmRulesRequest request) {
        planning.lockProject(projectId);
        // Turning rules off stays possible while the app is off: a project can always withdraw an automation.
        if (request.turnsAnyOn()) {
            projectApps.requireActive(projectId, ForgeAutomationApp.ID);
        }
        // Refused rather than ignored, so an API client learns the rule cannot apply; turning it off stays
        // possible, and a value set while the project was Kanban is kept for a switch back.
        if (Boolean.TRUE.equals(request.startStoryOnBranch()) && !projectType.isKanban(projectId)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.PROJECT_TYPE_MISMATCH,
                    "A new branch starts its story only in a KANBAN project: a Scrum story starts with its sprint");
        }
        ProjectScmSettings settings = stored(projectId);
        if (request.startStoryOnBranch() != null) {
            settings.setStartStoryOnBranch(request.startStoryOnBranch());
        }
        if (request.closeTasksOnMerge() != null) {
            settings.setCloseTasksOnMerge(request.closeTasksOnMerge());
        }
        if (request.closeTaskOnClosingCommit() != null) {
            settings.setCloseTaskOnClosingCommit(request.closeTaskOnClosingCommit());
        }
        if (request.closeStoryOnMerge() != null) {
            settings.setCloseStoryOnMerge(request.closeStoryOnMerge());
        }
        settingsRepository.save(settings);
        return rulesOf(settings);
    }

    /** Rules of a project for the forge automation (no caller identity there). */
    @Transactional(readOnly = true)
    ScmRulesDto rulesFor(Long projectId) {
        return rulesOf(current(projectId));
    }

    /** Parser of the project's current patterns, for webhook processing (no caller identity there). */
    @Transactional(readOnly = true)
    ReferenceParser parserFor(Long projectId) {
        ProjectScmSettings settings = current(projectId);
        String prefix = settings.getReferencePrefix() == null ? pkey(projectId) : settings.getReferencePrefix();
        return ReferenceParser.of(prefix, settings.getStoryPattern(), settings.getTaskPattern(),
                keywords(settings));
    }

    /** Reference of a story in the project's current pattern, e.g. "KAN-12" (no caller identity check). */
    @Transactional(readOnly = true)
    String storyReference(Long projectId, int uid) {
        ProjectScmSettings settings = current(projectId);
        String prefix = settings.getReferencePrefix() == null ? pkey(projectId) : settings.getReferencePrefix();
        return ReferenceParser.format(settings.getStoryPattern(), prefix, uid);
    }

    /** Branch name of a story from the project's branch template (no caller identity check). */
    @Transactional(readOnly = true)
    String branchName(Long projectId, int uid, String storyName) {
        try {
            return BranchNamer.of(current(projectId).getBranchTemplate())
                    .name(storyReference(projectId, uid), uid, storyName);
        } catch (IllegalArgumentException exception) {
            throw new ApiRuntimeException(HttpStatus.UNPROCESSABLE_CONTENT, Code.INVALID_BRANCH_TEMPLATE,
                    exception.getMessage());
        }
    }

    /** The project's release tag pattern, e.g. "v{version}" (no caller identity check). */
    @Transactional(readOnly = true)
    String releaseTagPattern(Long projectId) {
        return current(projectId).getReleaseTagPattern();
    }

    @Transactional(readOnly = true)
    boolean commentsOnReviews(Long projectId) {
        return current(projectId).isCommentOnReviews();
    }

    private ProjectScmSettings current(Long projectId) {
        return settingsRepository.findByProjectId(projectId).orElseGet(ProjectScmSettings::new);
    }

    private ProjectScmSettings stored(Long projectId) {
        return settingsRepository.findByProjectId(projectId).orElseGet(() -> {
            ProjectScmSettings created = new ProjectScmSettings();
            created.setProjectId(projectId);
            return created;
        });
    }

    private static List<String> keywords(ProjectScmSettings settings) {
        return settings.getClosingKeywords().isEmpty() ? List.of()
                : Arrays.asList(settings.getClosingKeywords().split(","));
    }

    private static ScmRulesDto rulesOf(ProjectScmSettings settings) {
        return new ScmRulesDto(settings.isStartStoryOnBranch(), settings.isCloseTasksOnMerge(),
                settings.isCloseTaskOnClosingCommit(), settings.isCloseStoryOnMerge());
    }

    private String pkey(Long projectId) {
        return projectRepository.findById(projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND))
                .getPkey();
    }

    private static ScmSettingsDto toDto(ProjectScmSettings settings, String pkey) {
        return new ScmSettingsDto(settings.getReferencePrefix(),
                settings.getReferencePrefix() == null ? pkey : settings.getReferencePrefix(),
                settings.getStoryPattern(), settings.getTaskPattern(), keywords(settings), settings.getBranchTemplate(),
                settings.isCommentOnReviews(), settings.getReleaseTagPattern());
    }
}
