// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "notes_template")
@Getter
@Setter
public class NotesTemplate extends BaseEntity {

    public static final int MAX_NAME_LENGTH = 100;
    public static final int MAX_TEXT_LENGTH = 5000;
    public static final int MAX_SECTIONS = 20;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @Column(nullable = false, length = MAX_NAME_LENGTH)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private NotesFormat format;

    @Column(length = MAX_TEXT_LENGTH)
    private String header;

    @Column(length = MAX_TEXT_LENGTH)
    private String footer;

    @Column(nullable = false)
    private int position;

    @OneToMany(mappedBy = "template", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("position, id")
    private List<NotesTemplateSection> sections = new ArrayList<>();
}
