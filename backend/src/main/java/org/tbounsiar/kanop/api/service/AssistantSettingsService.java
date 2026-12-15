// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.dto.AssistantConnectionResultDto;
import org.tbounsiar.kanop.api.dto.AssistantSettingsDto;
import org.tbounsiar.kanop.api.dto.AssistantSettingsRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AssistantSettings;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.repository.AssistantSettingsRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.assistant.AssistantKeyCipher;
import org.tbounsiar.kanop.assistant.AssistantProviderClient;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;

/**
 * The model provider of the built-in assistant, for administrators. The API key is write-only: it is stored
 * encrypted and only its presence is ever read back. The assistant is enabled only after an administrator
 * consented to send project content to the provider; a consent is bound to the scheme, host and port of the base
 * URL, so any change of them needs a new consent, and a new provider or host deletes the stored key (it belonged to
 * the previous one).
 */
@Service
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AssistantSettingsService {

    private final AssistantSettingsRepository repository;
    private final ProjectRepository projectRepository;
    private final AssistantKeyCipher cipher;
    private final AssistantProviderClient client;
    private final AssistantUsage usage;
    private final AuditTrail auditTrail;
    private final Clock clock;
    private final PlatformTransactionManager transactionManager;

    @Transactional(readOnly = true)
    public AssistantSettingsDto get() {
        return toDto(repository.findFirstByOrderByIdAsc().orElseGet(AssistantSettings::new));
    }

    @Transactional
    public AssistantSettingsDto update(AssistantSettingsRequest request) {
        String baseUrl = AssistantProviderClient.normalizeBaseUrl(request.baseUrl());
        String host = AssistantProviderClient.host(baseUrl);
        String origin = AssistantProviderClient.origin(baseUrl);
        ensureRow();
        AssistantSettings settings = repository.findLocked().orElseThrow();
        List<String> changes = new ArrayList<>();

        String previousHost = AssistantProviderClient.host(settings.getBaseUrl());
        boolean newProvider = settings.getProvider() != null && settings.getProvider() != request.provider();
        boolean newHost = previousHost != null && !previousHost.equals(host);
        if (request.apiKey() != null) {
            settings.setApiKeyEnc(cipher.encrypt(request.apiKey()));
            changes.add("API key replaced");
        } else if ((newProvider || newHost) && settings.getApiKeyEnc() != null) {
            settings.setApiKeyEnc(null);
            changes.add("API key deleted");
        }
        changed(changes, "provider", settings.getProvider(), request.provider());
        settings.setProvider(request.provider());
        changed(changes, "host", previousHost, host);
        settings.setBaseUrl(baseUrl);
        changed(changes, "model", settings.getModel(), request.model().strip());
        settings.setModel(request.model().strip());

        if (settings.getConsentOrigin() != null && !settings.getConsentOrigin().equals(origin)) {
            clearConsent(settings);
        }
        if (Boolean.TRUE.equals(request.consent()) && settings.getConsentOrigin() == null) {
            settings.setConsentOrigin(origin);
            settings.setConsentAt(clock.instant());
            settings.setConsentBy(CurrentUser.get().map(KanopPrincipal::getUsername).orElse(null));
            auditTrail.record(AuditAction.ASSISTANT_CONSENT_GIVEN, AuditTarget.ASSISTANT, "host: " + host);
        }
        if (request.enabled()) {
            requireUsable(settings);
            if (settings.getConsentOrigin() == null) {
                throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ASSISTANT_CONSENT_REQUIRED,
                        "Enabling the assistant needs an administrator's consent to send project content to " + origin);
            }
        }
        changed(changes, "enabled", settings.isEnabled(), request.enabled());
        settings.setEnabled(request.enabled());

        Set<Long> projects = allowedProjects(request.allowedProjectIds());
        if (!projects.equals(settings.getAllowedProjectIds())) {
            changes.add("allowed projects: " + (projects.isEmpty() ? "all" : projects.size()));
            settings.getAllowedProjectIds().clear();
            settings.getAllowedProjectIds().addAll(projects);
        }
        changed(changes, "usage cap", settings.getUsageCap(), request.usageCap());
        settings.setUsageCap(request.usageCap());
        boolean newCount = settings.getUsageUnit() != request.usageUnit() || settings.getUsagePeriod() != request.usagePeriod();
        changed(changes, "usage unit", settings.getUsageUnit(), request.usageUnit());
        changed(changes, "usage period", settings.getUsagePeriod(), request.usagePeriod());
        settings.setUsageUnit(request.usageUnit());
        settings.setUsagePeriod(request.usagePeriod());
        if (newCount || settings.getUsagePeriodStart() == null) {
            usage.reset(settings);
        }

        repository.save(settings);
        if (!changes.isEmpty()) {
            auditTrail.record(AuditAction.ASSISTANT_SETTINGS_UPDATED, AuditTarget.ASSISTANT, String.join(", ", changes));
        }
        return toDto(settings);
    }

    /** Deletes the stored API key; an assistant whose provider needs one is disabled with it. */
    @Transactional
    public AssistantSettingsDto deleteApiKey() {
        AssistantSettings settings = repository.findLocked().orElseGet(AssistantSettings::new);
        if (settings.getApiKeyEnc() == null) {
            return toDto(settings);
        }
        settings.setApiKeyEnc(null);
        List<String> changes = new ArrayList<>(List.of("API key deleted"));
        if (settings.isEnabled() && settings.getProvider().requiresKey()) {
            settings.setEnabled(false);
            changes.add("enabled: true -> false");
        }
        repository.save(settings);
        auditTrail.record(AuditAction.ASSISTANT_SETTINGS_UPDATED, AuditTarget.ASSISTANT, String.join(", ", changes));
        return toDto(settings);
    }

    /**
     * Asks the provider of the stored settings whether it takes the stored key and knows the model. Not
     * transactional: the settings are read in the repository's own short transaction, so no database connection is
     * held while the provider answers.
     */
    public AssistantConnectionResultDto testConnection() {
        AssistantSettings settings = repository.findFirstByOrderByIdAsc().orElseGet(AssistantSettings::new);
        requireUsable(settings);
        return client.testConnection(settings.getProvider(), settings.getBaseUrl(), settings.getModel(),
                cipher.decrypt(settings.getApiKeyEnc()));
    }

    // The row is created in a transaction of its own, then locked: two first saves at once meet on the same row.
    // When both insert, the unique singleton column refuses the second, which then finds the first one's row.
    private void ensureRow() {
        TransactionTemplate own = new TransactionTemplate(transactionManager);
        own.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        try {
            own.executeWithoutResult(status -> repository.insertIfMissing());
        } catch (DataIntegrityViolationException exception) {
            // Inserted by the concurrent save.
        }
    }

    private static void requireUsable(AssistantSettings settings) {
        if (settings.getProvider() == null || settings.getBaseUrl() == null || settings.getModel() == null) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ASSISTANT_NOT_CONFIGURED,
                    "Set the provider, the base URL and the model first");
        }
        if (settings.getProvider().requiresKey() && settings.getApiKeyEnc() == null) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.ASSISTANT_NOT_CONFIGURED,
                    "The provider " + settings.getProvider() + " needs an API key: store one first");
        }
    }

    private static void clearConsent(AssistantSettings settings) {
        settings.setConsentOrigin(null);
        settings.setConsentAt(null);
        settings.setConsentBy(null);
    }

    private Set<Long> allowedProjects(List<Long> ids) {
        Set<Long> projects = new LinkedHashSet<>(ids);
        if (!projects.isEmpty() && projectRepository.countByIdIn(projects) != projects.size()) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND,
                    "An allowed project does not exist");
        }
        return projects;
    }

    private static void changed(List<String> changes, String name, Object before, Object after) {
        if (!Objects.equals(before, after)) {
            changes.add(name + ": " + before + " -> " + after);
        }
    }

    private AssistantSettingsDto toDto(AssistantSettings settings) {
        AssistantSettingsDto.Consent consent = settings.getConsentOrigin() == null ? null
                : new AssistantSettingsDto.Consent(settings.getConsentOrigin(), settings.getConsentAt(),
                        settings.getConsentBy());
        return new AssistantSettingsDto(settings.getProvider(), settings.getBaseUrl(), settings.getModel(),
                settings.getApiKeyEnc() != null, settings.isEnabled(), consent,
                List.copyOf(settings.getAllowedProjectIds()), settings.getUsageCap(), settings.getUsageUnit(),
                settings.getUsagePeriod(), usage.view(settings));
    }
}
