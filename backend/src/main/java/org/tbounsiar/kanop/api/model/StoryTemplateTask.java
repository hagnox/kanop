// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "story_template_task")
@Getter
@Setter
public class StoryTemplateTask extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "template_id", nullable = false)
    private StoryTemplate template;

    @Column(nullable = false)
    private int position;

    @Column(nullable = false, length = StoryTemplate.MAX_NAME_LENGTH)
    private String name;

    @Column(length = StoryTemplate.MAX_DESCRIPTION_LENGTH)
    private String description;

    @Column(precision = 8, scale = 2)
    private BigDecimal estimation;

    @Column(length = 7)
    private String color;

    // A branch is created in this repository for stories using the template (null = none chosen).
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "repository_id")
    private ScmRepository repository;
}
