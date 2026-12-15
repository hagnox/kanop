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
import lombok.Getter;
import lombok.Setter;
import org.tbounsiar.kanop.api.event.ChangeSource;
import org.tbounsiar.kanop.api.event.StateChangeCause;

/**
 * One entry of a story, task or feature history. Field changes carry the old and new values; the
 * snapshot keeps the tracked fields after the change, the baseline of the next comparison.
 */
@Entity
@Table(name = "activity")
@Getter
@Setter
public class Activity extends BaseEntity {

    public static final int MAX_VALUE_LENGTH = 500;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @Enumerated(EnumType.STRING)
    @Column(name = "target_type", nullable = false, length = 16)
    private CommentTargetType targetType;

    @Column(name = "target_id", nullable = false)
    private Long targetId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ActivityCode code;

    @Column(length = 50)
    private String field;

    @Column(name = "old_value", length = MAX_VALUE_LENGTH)
    private String oldValue;

    @Column(name = "new_value", length = MAX_VALUE_LENGTH)
    private String newValue;

    @Column(columnDefinition = "text")
    private String snapshot;

    @Enumerated(EnumType.STRING)
    @Column(length = 32)
    private StateChangeCause.Kind cause;

    @Column(name = "cause_label", length = MAX_VALUE_LENGTH)
    private String causeLabel;

    @Enumerated(EnumType.STRING)
    @Column(length = 16)
    private ChangeSource source;
}
