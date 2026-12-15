// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

// Kept out of User so that loading a user never loads the image bytes.
@Entity
@Table(name = "user_photo")
@Getter
@Setter
public class UserPhoto {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(nullable = false)
    private byte[] content;

    @Column(name = "content_type", nullable = false, length = 32)
    private String contentType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private PhotoSource source;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
