// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.util.List;
import java.util.Locale;
import lombok.Getter;
import lombok.Setter;

/** A tag of the catalogue: global (no project, managed by administrators) or of one project. */
@Entity
@Table(name = "tag")
@Getter
@Setter
public class Tag extends BaseEntity {

    public static final int MAX_DESCRIPTION_LENGTH = 500;

    /**
     * The colours a tag may take. The first seven are the colours the interface used to derive from free tag
     * names, so migrated tags keep theirs.
     */
    public static final List<String> PALETTE = List.of(
            "#ff6b1c", "#27d285", "#297afc", "#c88cff", "#ff3e33", "#00bae8", "#a0522d",
            "#ffcc01", "#e6007e", "#2e7d32", "#3f51b5", "#78909c");

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "project_id")
    private Project project;

    @Column(nullable = false, length = Tags.MAX_LENGTH)
    private String name;

    @Column(name = "name_key", nullable = false, length = 100)
    private String nameKey;

    @Column(nullable = false, length = 7)
    private String color;

    @Column(length = MAX_DESCRIPTION_LENGTH)
    private String description;

    @Column(nullable = false)
    private boolean archived;

    public boolean isGlobal() {
        return project == null;
    }

    public static String key(String name) {
        return name.strip().toLowerCase(Locale.ROOT);
    }

    @PrePersist
    @PreUpdate
    void keyName() {
        nameKey = key(name);
    }
}
