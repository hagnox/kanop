// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.NotesTemplateDto;
import org.tbounsiar.kanop.api.dto.NotesTemplateRequest;
import org.tbounsiar.kanop.api.model.NotesFormat;
import org.tbounsiar.kanop.api.model.StoryType;
import org.tbounsiar.kanop.api.service.NotesService;
import org.tbounsiar.kanop.api.service.NotesTemplateService;

@Component
@RequiredArgsConstructor
public class NotesTemplateTools {

    private static final String PLACEHOLDERS = "Placeholders: {project.key}, {project.name}, {release.name}, "
            + "{release.startDate}, {release.endDate}, {sprint.number}, {sprint.goal}, {sprint.startDate}, "
            + "{sprint.endDate}, {sprint.deliveredVersion} (sprint ones are empty in release notes); in line templates "
            + "also {story.ref}, {story.uid}, {story.name}, {story.type}, {story.effort}, {story.url}, "
            + "{story.feature}, {story.sprint}. Values are escaped for the format; unknown placeholders stay as typed.";
    private static final String SECTIONS_HELP = "Complete ordered section list, each {header?, footer?, storyType? "
            + "(USER_STORY, DEFECT, TECHNICAL; omitted = every type), tags? (names; a story with any of them; "
            + "omitted = every story), lineTemplate (one line per done story)}. A section without stories is left out.";

    private final ToolSupport support;
    private final NotesTemplateService templates;
    private final NotesService notes;

    @McpTool(name = "list_notes_templates",
            description = "List the release and sprint notes templates of a project with their sections.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object listNotesTemplates(@McpToolParam(description = "Numeric id of the project") Long projectId) {
        return support.call(() -> templates.list(projectId));
    }

    @McpTool(name = "get_notes_template", description = "Get one notes template by id.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getNotesTemplate(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the notes template") Long templateId) {
        return support.call(() -> templates.get(projectId, templateId));
    }

    @McpTool(name = "create_notes_template",
            description = "Create a notes template (Product Owner or Scrum Master). The name is unique in the project, "
                    + "ignoring case. " + PLACEHOLDERS,
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = false, openWorldHint = false))
    public Object createNotesTemplate(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Template name, up to 100 characters") String name,
            @McpToolParam(description = "MARKDOWN or HTML: how values are escaped and the file extension") NotesFormat format,
            @McpToolParam(description = "Text written first, up to 5000 characters", required = false) String header,
            @McpToolParam(description = "Text written last, up to 5000 characters", required = false) String footer,
            @McpToolParam(description = SECTIONS_HELP, required = false) List<Map<String, Object>> sections) {
        return support.call(() -> templates.create(projectId, support.validated(
                new NotesTemplateRequest(name, format, header, footer, sectionRequests(sections)))));
    }

    @McpTool(name = "update_notes_template",
            description = "Partially update a notes template: only the given fields change. An empty string clears "
                    + "the header or the footer; a given section list replaces the whole previous list. " + PLACEHOLDERS,
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = false, idempotentHint = true, openWorldHint = false))
    public Object updateNotesTemplate(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the notes template") Long templateId,
            @McpToolParam(description = "Template name; omit to keep", required = false) String name,
            @McpToolParam(description = "MARKDOWN or HTML; omit to keep", required = false) NotesFormat format,
            @McpToolParam(description = "Header; omit to keep, empty string to clear", required = false) String header,
            @McpToolParam(description = "Footer; omit to keep, empty string to clear", required = false) String footer,
            @McpToolParam(description = SECTIONS_HELP + " Omit to keep the current sections.", required = false)
            List<Map<String, Object>> sections) {
        return support.call(() -> {
            NotesTemplateDto current = templates.get(projectId, templateId);
            List<NotesTemplateRequest.Section> kept = sections != null ? sectionRequests(sections)
                    : current.sections().stream().map(section -> new NotesTemplateRequest.Section(section.header(),
                            section.footer(), section.storyType(), section.tags(), section.lineTemplate())).toList();
            return templates.update(projectId, templateId, support.validated(new NotesTemplateRequest(
                    ToolSupport.keep(name, current.name()), ToolSupport.keep(format, current.format()),
                    ToolSupport.text(header, current.header()), ToolSupport.text(footer, current.footer()), kept)));
        });
    }

    @McpTool(name = "delete_notes_template",
            description = "Destructive: delete a notes template.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = false, openWorldHint = false))
    public Object deleteNotesTemplate(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the notes template") Long templateId) {
        return support.run(() -> templates.delete(projectId, templateId));
    }

    @McpTool(name = "generate_sprint_notes",
            description = "Write the notes of a sprint from a notes template: its done stories in rank order. Returns "
                    + "{templateId, format, fileName, text}. Story names in the text are written by project members.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object generateSprintNotes(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the sprint") Long sprintId,
            @McpToolParam(description = "Numeric id of the notes template") Long templateId) {
        return support.call(() -> notes.sprintNotes(projectId, sprintId, templateId));
    }

    @McpTool(name = "generate_release_notes",
            description = "Write the notes of a release from a notes template: the done stories of all its sprints, "
                    + "sprint by sprint in rank order. Returns {templateId, format, fileName, text}. Story names in the "
                    + "text are written by project members.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object generateReleaseNotes(
            @McpToolParam(description = "Numeric id of the project") Long projectId,
            @McpToolParam(description = "Numeric id of the release") Long releaseId,
            @McpToolParam(description = "Numeric id of the notes template") Long templateId) {
        return support.call(() -> notes.releaseNotes(projectId, releaseId, templateId));
    }

    // A schema generated from the record would make its optional fields required, so sections arrive as plain maps.
    private static List<NotesTemplateRequest.Section> sectionRequests(List<Map<String, Object>> sections) {
        if (sections == null) {
            return null;
        }
        return sections.stream().map(section -> new NotesTemplateRequest.Section(text(section.get("header")),
                text(section.get("footer")),
                ToolSupport.enumValue(StoryType.class, section.get("storyType"), "storyType"),
                tags(section.get("tags")), text(section.get("lineTemplate")))).toList();
    }

    private static List<String> tags(Object value) {
        if (value == null) {
            return List.of();
        }
        if (value instanceof List<?> list) {
            return list.stream().map(String::valueOf).toList();
        }
        return List.of(String.valueOf(value));
    }

    private static String text(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}
