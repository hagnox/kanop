// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/**
 * One message of an assistant conversation. An ASSISTANT message keeps the tool calls the model asked for (JSON);
 * each call gets a TOOL message with its result. A write is a TOOL message with a confirmation state: its arguments
 * are the ones it will run with, kept on the server so the confirmation runs exactly what the user saw.
 */
@Entity
@Table(name = "assistant_message")
@Getter
@Setter
public class AssistantMessage extends BaseEntity {

    public enum Role { USER, ASSISTANT, TOOL }

    /** RUNNING: confirmed and being run, so a second click cannot run it again. */
    public enum Confirmation { PENDING, RUNNING, CONFIRMED, CANCELLED }

    @Column(name = "conversation_id", nullable = false, updatable = false)
    private Long conversationId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Role role;

    @Column(columnDefinition = "text")
    private String content;

    @Column(name = "tool_calls", columnDefinition = "text")
    private String toolCalls;

    @Column(name = "tool_call_id", length = 200)
    private String toolCallId;

    @Column(name = "tool_name", length = 100)
    private String toolName;

    @Column(columnDefinition = "text")
    private String arguments;

    @Column(name = "tool_error", nullable = false)
    private boolean toolError;

    @Enumerated(EnumType.STRING)
    @Column(length = 16)
    private Confirmation confirmation;

    @Column(name = "before_state", columnDefinition = "text")
    private String beforeState;
}
