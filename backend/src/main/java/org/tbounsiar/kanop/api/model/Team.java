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

// The owner acts as Scrum Master of the team and Product Owner of its projects (legacy ACL owner).
@Entity
@Table(name = "team")
@Getter
@Setter
public class Team extends BaseEntity {

    @Column(nullable = false)
    private String name;

    @Column(length = 1000)
    private String description;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    // Created by a directory over SCIM: only these teams are SCIM Groups.
    @Column(nullable = false)
    private boolean provisioned;

    @Column(name = "external_id")
    private String externalId;
}
