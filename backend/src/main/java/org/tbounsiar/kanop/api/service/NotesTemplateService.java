// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.NotesTemplateDto;
import org.tbounsiar.kanop.api.dto.NotesTemplateRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.NotesTemplate;
import org.tbounsiar.kanop.api.model.NotesTemplateSection;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.repository.NotesTemplateRepository;

/**
 * Per-project templates of the generated release and sprint notes. Read by everyone who sees the project, managed by
 * the Product Owner and the Scrum Master.
 */
@Service
@RequiredArgsConstructor
public class NotesTemplateService {

    private final NotesTemplateRepository templateRepository;
    private final PlanningSupport planning;

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public List<NotesTemplateDto> list(Long projectId) {
        return templateRepository.findByProjectIdOrderByPositionAscIdAsc(projectId).stream()
                .map(NotesTemplateDto::of).toList();
    }

    @PreAuthorize("@security.visible(#projectId)")
    @Transactional(readOnly = true)
    public NotesTemplateDto get(Long projectId, Long id) {
        return NotesTemplateDto.of(find(projectId, id));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public NotesTemplateDto create(Long projectId, NotesTemplateRequest request) {
        Project project = planning.lockProject(projectId);
        List<NotesTemplate> templates = templateRepository.findByProjectIdOrderByPositionAscIdAsc(projectId);
        requireUniqueName(templates, request.name(), null);
        return NotesTemplateDto.of(add(project, templates.size() + 1, request));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public NotesTemplateDto update(Long projectId, Long id, NotesTemplateRequest request) {
        planning.lockProject(projectId);
        NotesTemplate template = find(projectId, id);
        requireUniqueName(templateRepository.findByProjectIdOrderByPositionAscIdAsc(projectId), request.name(), id);
        fill(template, request);
        return NotesTemplateDto.of(template);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public void delete(Long projectId, Long id) {
        planning.lockProject(projectId);
        templateRepository.delete(find(projectId, id));
        List<NotesTemplate> remaining = templateRepository.findByProjectIdOrderByPositionAscIdAsc(projectId).stream()
                .filter(template -> !template.getId().equals(id)).toList();
        for (int index = 0; index < remaining.size(); index++) {
            remaining.get(index).setPosition(index + 1);
        }
    }

    /** Called inside the project creation, which has already checked who may create the project. */
    void addDefaults(Project project) {
        for (int index = 0; index < NotesTemplateDefaults.TEMPLATES.size(); index++) {
            add(project, index + 1, NotesTemplateDefaults.TEMPLATES.get(index));
        }
    }

    NotesTemplate find(Long projectId, Long id) {
        return templateRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.NOTES_TEMPLATE_NOT_FOUND));
    }

    private NotesTemplate add(Project project, int position, NotesTemplateRequest request) {
        NotesTemplate template = new NotesTemplate();
        template.setProject(project);
        template.setPosition(position);
        fill(template, request);
        return templateRepository.save(template);
    }

    // The whole section list is replaced on update: the editor always sends the complete ordered list.
    private static void fill(NotesTemplate template, NotesTemplateRequest request) {
        template.setName(request.name().strip());
        template.setFormat(request.format());
        template.setHeader(request.header());
        template.setFooter(request.footer());
        template.getSections().clear();
        List<NotesTemplateRequest.Section> sections = request.sections() == null ? List.of() : request.sections();
        for (int index = 0; index < sections.size(); index++) {
            NotesTemplateRequest.Section source = sections.get(index);
            NotesTemplateSection section = new NotesTemplateSection();
            section.setTemplate(template);
            section.setPosition(index + 1);
            section.setHeader(source.header());
            section.setFooter(source.footer());
            section.setStoryType(source.storyType());
            section.getTags().addAll(distinctTags(source.tags()));
            section.setLineTemplate(source.lineTemplate());
            template.getSections().add(section);
        }
    }

    private static List<String> distinctTags(List<String> tags) {
        Map<String, String> byKey = new LinkedHashMap<>();
        if (tags != null) {
            tags.forEach(tag -> byKey.putIfAbsent(tag.strip().toLowerCase(Locale.ROOT), tag.strip()));
        }
        return List.copyOf(byKey.values());
    }

    private static void requireUniqueName(List<NotesTemplate> templates, String name, Long ownId) {
        boolean taken = templates.stream().anyMatch(template -> !template.getId().equals(ownId)
                && template.getName().equalsIgnoreCase(name.strip()));
        if (taken) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.NOTES_TEMPLATE_NAME_TAKEN);
        }
    }
}
