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

@Entity
@Table(name = "user_identity")
@Getter
@Setter
public class UserIdentity extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(nullable = false, length = 512)
    private String issuer;

    @Column(nullable = false)
    private String subject;

    @Column(name = "registration_id", length = 100)
    private String registrationId;

    @Column(name = "picture_url", length = 2048)
    private String pictureUrl;

    // What the provider vouched for at the last sign-in through this identity (null when it asserted none).
    @Column(name = "asserted_email")
    private String assertedEmail;
}
