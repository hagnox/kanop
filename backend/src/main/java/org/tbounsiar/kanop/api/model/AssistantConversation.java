// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/** A conversation of one user with the built-in assistant; projectId and sprintId are the page of the last message. */
@Entity
@Table(name = "assistant_conversation")
@Getter
@Setter
public class AssistantConversation extends BaseEntity {

    public static final int MAX_TITLE_LENGTH = 100;

    @Column(name = "user_id", nullable = false, updatable = false)
    private Long userId;

    @Column(nullable = false, length = MAX_TITLE_LENGTH)
    private String title;

    @Column(name = "project_id")
    private Long projectId;

    @Column(name = "sprint_id")
    private Long sprintId;
}
