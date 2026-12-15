// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.LinkedHashSet;
import java.util.Set;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "notes_template_section")
@Getter
@Setter
public class NotesTemplateSection extends BaseEntity {

    public static final int MAX_TEXT_LENGTH = 2000;
    public static final int MAX_TAGS = 20;
    public static final int MAX_TAG_LENGTH = 50;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "template_id", nullable = false)
    private NotesTemplate template;

    @Column(nullable = false)
    private int position;

    @Column(length = MAX_TEXT_LENGTH)
    private String header;

    @Column(length = MAX_TEXT_LENGTH)
    private String footer;

    @Enumerated(EnumType.STRING)
    @Column(name = "story_type", length = 16)
    private StoryType storyType;

    @Column(name = "line_template", nullable = false, length = MAX_TEXT_LENGTH)
    private String lineTemplate;

    // Tag names matched ignoring case, not tag rows: deleting a tag leaves the template as the PO wrote it.
    @ElementCollection
    @CollectionTable(name = "notes_template_section_tag", joinColumns = @JoinColumn(name = "section_id"))
    @Column(name = "name", length = MAX_TAG_LENGTH)
    private Set<String> tags = new LinkedHashSet<>();
}
