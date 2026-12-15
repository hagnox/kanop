// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.CreateScmConnectionRequest;
import org.tbounsiar.kanop.api.dto.ScmConnectionDto;
import org.tbounsiar.kanop.api.dto.UpdateScmConnectionRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.ScmConnection;
import org.tbounsiar.kanop.api.repository.ScmConnectionRepository;
import org.tbounsiar.kanop.scm.ForgeHttp;
import org.tbounsiar.kanop.scm.ScmProvider;
import org.tbounsiar.kanop.scm.ScmProviders;
import org.tbounsiar.kanop.scm.ScmSecretCipher;

/**
 * Forge connections of a project, managed by the Product Owner and the Scrum Master. Secrets are
 * encrypted before they reach the entity and are never returned. Deleting a connection deletes its
 * repositories, their development links and pending deliveries. A new base URL (scheme, host, port or
 * path) discards the stored API token and webhook secret: they were given for the old address and
 * must not follow it to another service.
 */
@Service
@RequiredArgsConstructor
public class ScmConnectionService {

    public static final String WEBHOOK_PATH = "/api/v1/scm/webhooks/";

    private final ScmConnectionRepository connectionRepository;
    private final ScmProviders providers;
    private final ScmSecretCipher cipher;
    private final ForgeHttp http;
    private final PlanningSupport planning;
    private final PublicLinks links;

    @PreAuthorize("@security.visible(#projectId) and @security.isPoOrSm(#projectId)")
    @Transactional(readOnly = true)
    public List<ScmConnectionDto> list(Long projectId) {
        return connectionRepository.findByProjectIdOrderByNameAscIdAsc(projectId).stream().map(this::toDto).toList();
    }

    @PreAuthorize("@security.visible(#projectId) and @security.isPoOrSm(#projectId)")
    @Transactional(readOnly = true)
    public ScmConnectionDto get(Long projectId, Long id) {
        return toDto(find(projectId, id));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ScmConnectionDto create(Long projectId, CreateScmConnectionRequest request) {
        ScmConnection connection = new ScmConnection();
        connection.setProject(planning.lockProject(projectId));
        ScmProvider provider = providers.get(request.type());
        String name = request.name().strip();
        requireUniqueName(projectId, name, null);
        connection.setType(request.type());
        connection.setName(name);
        connection.setBaseUrl(baseUrl(provider, request.baseUrl()));
        connection.setWebhookSecretEnc(cipher.encrypt(request.webhookSecret()));
        String credential = blankToNull(request.apiCredential());
        connection.setApiCredentialEnc(credential == null ? null : cipher.encrypt(credential));
        return toDto(connectionRepository.save(connection));
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public ScmConnectionDto update(Long projectId, Long id, UpdateScmConnectionRequest request) {
        planning.lockProject(projectId);
        ScmConnection connection = find(projectId, id);
        String name = request.name().strip();
        requireUniqueName(projectId, name, connection);
        connection.setName(name);
        String baseUrl = baseUrl(providers.get(connection.getType()), request.baseUrl());
        boolean moved = !sameAddress(connection.getBaseUrl(), baseUrl);
        connection.setBaseUrl(baseUrl);
        boolean cleared = false;
        if (request.webhookSecret() != null) {
            connection.setWebhookSecretEnc(cipher.encrypt(request.webhookSecret()));
        } else if (moved && connection.getWebhookSecretEnc() != null) {
            connection.setWebhookSecretEnc(null);
            cleared = true;
        }
        String credential = request.apiCredential() == null ? null : blankToNull(request.apiCredential());
        if (credential != null) {
            connection.setApiCredentialEnc(cipher.encrypt(credential));
        } else if (request.apiCredential() != null) {
            connection.setApiCredentialEnc(null);
        } else if (moved && connection.getApiCredentialEnc() != null) {
            connection.setApiCredentialEnc(null);
            cleared = true;
        }
        return toDto(connection, cleared);
    }

    @PreAuthorize("@security.visible(#projectId) and @security.poOrSmWritable(#projectId)")
    @Transactional
    public void delete(Long projectId, Long id) {
        planning.lockProject(projectId);
        connectionRepository.delete(find(projectId, id));
    }

    ScmConnection find(Long projectId, Long id) {
        return connectionRepository.findByIdAndProjectId(id, projectId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.SCM_CONNECTION_NOT_FOUND));
    }

    private void requireUniqueName(Long projectId, String name, ScmConnection own) {
        if ((own == null || !own.getName().equalsIgnoreCase(name))
                && connectionRepository.existsByProjectIdAndNameIgnoreCase(projectId, name)) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.SCM_CONNECTION_NAME_TAKEN);
        }
    }

    private ScmConnectionDto toDto(ScmConnection connection) {
        return toDto(connection, false);
    }

    private ScmConnectionDto toDto(ScmConnection connection, boolean secretsCleared) {
        return ScmConnectionDto.of(connection, links.page(WEBHOOK_PATH + connection.getId()), secretsCleared);
    }

    // Stored before the default port was dropped from the canonical form, or on a host no longer allowed.
    private boolean sameAddress(String stored, String normalized) {
        try {
            return http.normalizeBaseUrl(stored).equals(normalized);
        } catch (ApiRuntimeException exception) {
            return false;
        }
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    // Empty means the forge's public instance; a self-hosted only forge (Gitea, Forgejo) has none.
    private String baseUrl(ScmProvider provider, String requested) {
        String baseUrl = blankToNull(requested) == null ? provider.defaultBaseUrl() : requested;
        if (baseUrl == null) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.SCM_BASE_URL_NOT_ALLOWED,
                    "A " + provider.type() + " connection needs the base URL of its server");
        }
        return http.normalizeBaseUrl(baseUrl);
    }
}
