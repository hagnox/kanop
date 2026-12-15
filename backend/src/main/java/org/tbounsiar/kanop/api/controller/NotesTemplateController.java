// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.GeneratedNotesDto;
import org.tbounsiar.kanop.api.dto.NotesTemplateDto;
import org.tbounsiar.kanop.api.dto.NotesTemplateRequest;
import org.tbounsiar.kanop.api.service.NotesService;
import org.tbounsiar.kanop.api.service.NotesTemplateService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
@RequiredArgsConstructor
public class NotesTemplateController {

    private final NotesTemplateService templateService;
    private final NotesService notesService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/notes-templates")
    public List<NotesTemplateDto> list(@PathVariable Long projectId) {
        return templateService.list(projectId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/notes-templates/{id}")
    public NotesTemplateDto get(@PathVariable Long projectId, @PathVariable Long id) {
        return templateService.get(projectId, id);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/notes-templates")
    @ResponseStatus(HttpStatus.CREATED)
    public NotesTemplateDto create(@PathVariable Long projectId, @Valid @RequestBody NotesTemplateRequest request) {
        return templateService.create(projectId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/notes-templates/{id}")
    public NotesTemplateDto update(@PathVariable Long projectId, @PathVariable Long id,
                                   @Valid @RequestBody NotesTemplateRequest request) {
        return templateService.update(projectId, id, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/notes-templates/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long projectId, @PathVariable Long id) {
        templateService.delete(projectId, id);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/sprints/{sprintId}/notes")
    public GeneratedNotesDto sprintNotes(@PathVariable Long projectId, @PathVariable Long sprintId,
                                         @RequestParam Long templateId) {
        return notesService.sprintNotes(projectId, sprintId, templateId);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/releases/{releaseId}/notes")
    public GeneratedNotesDto releaseNotes(@PathVariable Long projectId, @PathVariable Long releaseId,
                                          @RequestParam Long templateId) {
        return notesService.releaseNotes(projectId, releaseId, templateId);
    }
}
