// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Set;
import lombok.Getter;
import lombok.Setter;

/** The assistant's model provider. The API key is stored encrypted (AssistantKeyCipher) and never read back out. */
@Entity
@Table(name = "assistant_settings")
@Getter
@Setter
public class AssistantSettings extends BaseEntity {

    public static final int MAX_BASE_URL_LENGTH = 500;
    public static final int MAX_MODEL_LENGTH = 200;
    public static final int MAX_API_KEY_LENGTH = 1000;

    @Enumerated(EnumType.STRING)
    @Column(length = 32)
    private AssistantProvider provider;

    @Column(name = "base_url", length = MAX_BASE_URL_LENGTH)
    private String baseUrl;

    @Column(length = MAX_MODEL_LENGTH)
    private String model;

    @Column(name = "api_key_enc", length = 4000)
    private String apiKeyEnc;

    @Column(nullable = false)
    private boolean enabled;

    @Column(name = "consent_origin", length = 300)
    private String consentOrigin;

    @Column(name = "consent_at")
    private Instant consentAt;

    @Column(name = "consent_by", length = 100)
    private String consentBy;

    @Column(name = "usage_cap")
    private Long usageCap;

    @Enumerated(EnumType.STRING)
    @Column(name = "usage_unit", nullable = false, length = 16)
    private AssistantUsageUnit usageUnit = AssistantUsageUnit.REQUESTS;

    @Enumerated(EnumType.STRING)
    @Column(name = "usage_period", nullable = false, length = 16)
    private AssistantUsagePeriod usagePeriod = AssistantUsagePeriod.MONTH;

    @Column(name = "usage_count", nullable = false)
    private long usageCount;

    @Column(name = "usage_period_start")
    private Instant usagePeriodStart;

    @ElementCollection
    @CollectionTable(name = "assistant_allowed_project", joinColumns = @JoinColumn(name = "settings_id"))
    @Column(name = "project_id", nullable = false)
    private Set<Long> allowedProjectIds = new LinkedHashSet<>();
}
