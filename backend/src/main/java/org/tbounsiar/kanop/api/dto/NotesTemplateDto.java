// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;
import org.tbounsiar.kanop.api.model.NotesFormat;
import org.tbounsiar.kanop.api.model.NotesTemplate;
import org.tbounsiar.kanop.api.model.NotesTemplateSection;
import org.tbounsiar.kanop.api.model.StoryType;

public record NotesTemplateDto(Long id, String name, NotesFormat format, String header, String footer, int position,
                               List<Section> sections) {

    public record Section(String header, String footer, StoryType storyType, List<String> tags,
                          String lineTemplate) {

        static Section of(NotesTemplateSection section) {
            return new Section(section.getHeader(), section.getFooter(), section.getStoryType(),
                    List.copyOf(section.getTags()), section.getLineTemplate());
        }
    }

    public static NotesTemplateDto of(NotesTemplate template) {
        return new NotesTemplateDto(template.getId(), template.getName(), template.getFormat(), template.getHeader(),
                template.getFooter(), template.getPosition(),
                template.getSections().stream().map(Section::of).toList());
    }
}
