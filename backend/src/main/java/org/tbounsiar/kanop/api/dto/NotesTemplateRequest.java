// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.tbounsiar.kanop.api.model.NotesFormat;
import org.tbounsiar.kanop.api.model.NotesTemplate;
import org.tbounsiar.kanop.api.model.NotesTemplateSection;
import org.tbounsiar.kanop.api.model.StoryType;

/** The sections are the complete ordered list (null means none); an update replaces the previous list. */
public record NotesTemplateRequest(
        @NotBlank @Size(max = NotesTemplate.MAX_NAME_LENGTH) String name,
        @NotNull NotesFormat format,
        @Size(max = NotesTemplate.MAX_TEXT_LENGTH) String header,
        @Size(max = NotesTemplate.MAX_TEXT_LENGTH) String footer,
        @Size(max = NotesTemplate.MAX_SECTIONS) List<@Valid @NotNull Section> sections) {

    /** storyType null: every type; tags empty or null: every story, otherwise the stories carrying any of them. */
    public record Section(
            @Size(max = NotesTemplateSection.MAX_TEXT_LENGTH) String header,
            @Size(max = NotesTemplateSection.MAX_TEXT_LENGTH) String footer,
            StoryType storyType,
            @Size(max = NotesTemplateSection.MAX_TAGS)
            List<@NotBlank @Size(max = NotesTemplateSection.MAX_TAG_LENGTH) String> tags,
            @NotBlank @Size(max = NotesTemplateSection.MAX_TEXT_LENGTH) String lineTemplate) {
    }
}
