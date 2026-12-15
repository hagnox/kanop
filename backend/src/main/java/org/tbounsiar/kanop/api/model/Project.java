// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "project")
@Getter
@Setter
public class Project extends BaseEntity {

    /** Project and documentation space keys: uppercase letters and digits, at least one letter. */
    public static final String KEY_PATTERN = "^[A-Z0-9]*[A-Z][A-Z0-9]*$";
    public static final int MAX_KEY_LENGTH = 10;

    @Pattern(regexp = KEY_PATTERN)
    @Column(nullable = false, length = MAX_KEY_LENGTH)
    private String pkey;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(columnDefinition = "text")
    private String description;

    @Column(name = "start_date", nullable = false)
    private LocalDate startDate;

    @Column(name = "end_date")
    private LocalDate endDate;

    @Column(name = "private_project", nullable = false)
    private boolean privateProject;

    @Column(nullable = false)
    private boolean archived;

    @Enumerated(EnumType.STRING)
    @Column(name = "planning_poker", nullable = false, length = 32)
    private PlanningPokerType planningPoker = PlanningPokerType.FIBONACCI;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ProjectType type = ProjectType.SCRUM;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "team_id", nullable = false)
    private Team team;

    // At most one portfolio per project (legacy Project.portfolio).
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "portfolio_id")
    private Portfolio portfolio;

    // The project owner is the owner of its team (legacy).
    public User getOwner() {
        return team.getOwner();
    }
}
