// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.GeneratedNotesDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.NotesFormat;
import org.tbounsiar.kanop.api.model.NotesTemplate;
import org.tbounsiar.kanop.api.model.NotesTemplateSection;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Release;
import org.tbounsiar.kanop.api.model.Sprint;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StoryState;
import org.tbounsiar.kanop.api.repository.ReleaseRepository;
import org.tbounsiar.kanop.api.repository.StoryRepository;

/**
 * Release and sprint notes: the done stories of the sprint (rank order) or of every sprint of the release (sprint
 * order, then rank), written through a notes template. Read-only; anyone who sees the project may generate them.
 */
@Service
@RequiredArgsConstructor
public class NotesService {

    private static final Set<String> URLS = Set.of("story.url");

    private final NotesTemplateService templates;
    private final PlanningSupport planning;
    private final ReleaseRepository releaseRepository;
    private final StoryRepository storyRepository;
    private final PublicLinks links;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public GeneratedNotesDto sprintNotes(Long projectId, Long sprintId, Long templateId) {
        Sprint sprint = planning.findSprint(projectId, sprintId);
        NotesTemplate template = templates.find(projectId, templateId);
        List<Story> stories = done(storyRepository.findBySprintIdOrderByRank(sprintId));
        Release release = sprint.getRelease();
        String fileName = release.getProject().getPkey() + "-sprint-" + sprint.getNumber() + "-notes";
        return generate(template, timeboxValues(release, sprint), stories, fileName);
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public GeneratedNotesDto releaseNotes(Long projectId, Long releaseId, Long templateId) {
        Release release = releaseRepository.findByIdAndProjectId(releaseId, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.RELEASE_NOT_FOUND));
        NotesTemplate template = templates.find(projectId, templateId);
        List<Story> stories = done(storyRepository.findByReleaseId(releaseId));
        String fileName = release.getProject().getPkey() + "-" + BranchNamer.slug(release.getName(),
                BranchNamer.MAX_SLUG_LENGTH) + "-notes";
        return generate(template, timeboxValues(release, null), stories, fileName);
    }

    // Legacy assembly: the template header, then each section that has stories (header, one line per story,
    // footer), then the template footer; every part ends with a line break and empty parts are left out.
    private GeneratedNotesDto generate(NotesTemplate template, Map<String, String> base, List<Story> stories,
                                       String fileName) {
        NotesFormat format = template.getFormat();
        StringBuilder text = new StringBuilder();
        line(text, template.getHeader(), base, format);
        for (NotesTemplateSection section : template.getSections()) {
            List<Story> matching = stories.stream().filter(story -> matches(section, story)).toList();
            if (matching.isEmpty()) {
                continue;
            }
            line(text, section.getHeader(), base, format);
            for (Story story : matching) {
                line(text, section.getLineTemplate(), storyValues(base, story), format);
            }
            line(text, section.getFooter(), base, format);
        }
        line(text, template.getFooter(), base, format);
        return new GeneratedNotesDto(template.getId(), format, fileName + "." + format.extension(), text.toString());
    }

    private static void line(StringBuilder text, String part, Map<String, String> values, NotesFormat format) {
        if (part != null && !part.isEmpty()) {
            text.append(NotesRenderer.render(part, values, URLS, format)).append('\n');
        }
    }

    private static boolean matches(NotesTemplateSection section, Story story) {
        if (section.getStoryType() != null && section.getStoryType() != story.getType()) {
            return false;
        }
        if (section.getTags().isEmpty()) {
            return true;
        }
        Set<String> wanted = section.getTags().stream().map(NotesService::key).collect(Collectors.toSet());
        return story.getTags().stream().anyMatch(tag -> wanted.contains(key(tag.getName())));
    }

    private static Map<String, String> timeboxValues(Release release, Sprint sprint) {
        Project project = release.getProject();
        Map<String, String> values = new HashMap<>();
        values.put("project.key", project.getPkey());
        values.put("project.name", project.getName());
        values.put("release.name", release.getName());
        values.put("release.startDate", date(release.getStartDate()));
        values.put("release.endDate", date(release.getEndDate()));
        values.put("sprint.number", sprint == null ? "" : String.valueOf(sprint.getNumber()));
        values.put("sprint.goal", sprint == null ? "" : Objects.toString(sprint.getGoal(), ""));
        values.put("sprint.startDate", sprint == null ? "" : date(sprint.getStartDate()));
        values.put("sprint.endDate", sprint == null ? "" : date(sprint.getEndDate()));
        values.put("sprint.deliveredVersion", sprint == null ? "" : Objects.toString(sprint.getDeliveredVersion(), ""));
        return values;
    }

    private Map<String, String> storyValues(Map<String, String> base, Story story) {
        Map<String, String> values = new HashMap<>(base);
        values.put("story.ref", story.getProject().getPkey() + "-" + story.getUid());
        values.put("story.uid", String.valueOf(story.getUid()));
        values.put("story.name", story.getName());
        values.put("story.type", story.getType().name());
        values.put("story.effort", effort(story.getEffort()));
        values.put("story.url", links.story(story.getProject().getId(), story.getId()));
        values.put("story.feature", story.getFeature() == null ? "" : story.getFeature().getName());
        values.put("story.sprint", story.getSprint() == null ? "" : String.valueOf(story.getSprint().getNumber()));
        return values;
    }

    private static List<Story> done(List<Story> stories) {
        return stories.stream().filter(story -> story.getState() == StoryState.DONE).toList();
    }

    private static String date(LocalDate date) {
        return date == null ? "" : date.toString();
    }

    private static String effort(BigDecimal effort) {
        return effort == null ? "" : effort.stripTrailingZeros().toPlainString();
    }

    private static String key(String tag) {
        return tag.strip().toLowerCase(Locale.ROOT);
    }
}
