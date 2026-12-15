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

/** A forge account used by one project. Both secrets are stored encrypted (ScmSecretCipher). */
@Entity
@Table(name = "scm_connection")
@Getter
@Setter
public class ScmConnection extends BaseEntity {

    public static final int MAX_NAME_LENGTH = 100;
    public static final int MAX_BASE_URL_LENGTH = 500;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ScmType type;

    @Column(nullable = false, length = MAX_NAME_LENGTH)
    private String name;

    @Column(name = "base_url", nullable = false, length = MAX_BASE_URL_LENGTH)
    private String baseUrl;

    @Column(name = "api_credential_enc", length = 4000)
    private String apiCredentialEnc;

    @Column(name = "webhook_secret_enc", length = 4000)
    private String webhookSecretEnc;
}
