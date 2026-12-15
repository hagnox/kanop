// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/**
 * A documentation space: a page tree that belongs to no project, read and written by its own members. Its key
 * shares the namespace of the project keys.
 */
@Entity
@Table(name = "doc_space")
@Getter
@Setter
public class DocSpace extends BaseEntity {

    public static final int MAX_NAME_LENGTH = 200;

    @Column(nullable = false, length = 10, updatable = false)
    private String pkey;

    @Column(nullable = false, length = MAX_NAME_LENGTH)
    private String name;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by_id")
    private User createdBy;
}
