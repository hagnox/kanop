// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import org.tbounsiar.kanop.api.dto.NotesTemplateRequest;
import org.tbounsiar.kanop.api.dto.NotesTemplateRequest.Section;
import org.tbounsiar.kanop.api.model.NotesFormat;
import org.tbounsiar.kanop.api.model.StoryType;

/** The templates every project starts with. V83__notes_template.sql gave the same ones to the existing projects. */
final class NotesTemplateDefaults {

    private static final String MARKDOWN_LINE = "- [{story.ref}]({story.url}) {story.name}";
    private static final String HTML_LINE = "<li><a href=\"{story.url}\">{story.ref}</a> {story.name}</li>";

    static final List<NotesTemplateRequest> TEMPLATES = List.of(
            new NotesTemplateRequest("Release notes (Markdown)", NotesFormat.MARKDOWN,
                    "# {project.name} {release.name}", null, List.of(
                    new Section("\n## New features\n", null, StoryType.USER_STORY, List.of(), MARKDOWN_LINE),
                    new Section("\n## Bug fixes\n", null, StoryType.DEFECT, List.of(), MARKDOWN_LINE))),
            new NotesTemplateRequest("Release notes (HTML)", NotesFormat.HTML,
                    "<h1>{project.name} {release.name}</h1>", null, List.of(
                    new Section("<h2>New features</h2>\n<ul>", "</ul>", StoryType.USER_STORY, List.of(), HTML_LINE),
                    new Section("<h2>Bug fixes</h2>\n<ul>", "</ul>", StoryType.DEFECT, List.of(), HTML_LINE))));

    private NotesTemplateDefaults() {
    }
}
