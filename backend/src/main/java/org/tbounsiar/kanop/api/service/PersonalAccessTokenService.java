// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.CreatePersonalAccessTokenRequest;
import org.tbounsiar.kanop.api.dto.CreatedPersonalAccessTokenDto;
import org.tbounsiar.kanop.api.dto.PersonalAccessTokenDto;
import org.tbounsiar.kanop.api.dto.ProgrammaticAccessStateDto;
import org.tbounsiar.kanop.api.dto.TeamProjectDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.PersonalAccessToken;
import org.tbounsiar.kanop.api.model.ProgrammaticAccessSwitch;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.repository.PersonalAccessTokenRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.token.PersonalAccessTokenVerifier;
import org.tbounsiar.kanop.auth.token.PublicEndpoints;
import org.tbounsiar.kanop.auth.token.TokenLevel;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.config.security.ProjectSecurity;

@Service
@RequiredArgsConstructor
public class PersonalAccessTokenService {

    public static final String TOKEN_TYPE_CLAIM = "token_type";
    public static final String TOKEN_TYPE = "pat";

    private static final Set<String> ALLOWED_SCOPES = Set.of(PublicEndpoints.MCP_SCOPE, PublicEndpoints.API_SCOPE,
            PublicEndpoints.SCIM_SCOPE);

    private final PersonalAccessTokenRepository repository;
    private final UserRepository userRepository;
    private final JwtEncoder jwtEncoder;
    private final PublicEndpoints endpoints;
    private final KanopProperties properties;
    private final AuditTrail auditTrail;
    private final ProgrammaticAccess programmaticAccess;
    private final ProjectRepository projectRepository;
    private final ProjectSecurity projectSecurity;

    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public List<PersonalAccessTokenDto> list() {
        Long userId = sessionUserId();
        List<PersonalAccessToken> tokens = repository.findByUserIdOrderByCreatedAtDescIdDesc(userId);
        Map<Long, Project> projects = projectRepository.findAllById(tokens.stream()
                        .flatMap(token -> token.getProjectIds().stream()).collect(Collectors.toSet())).stream()
                .collect(Collectors.toMap(Project::getId, Function.identity()));
        return tokens.stream().map(token -> toDto(token, projects)).toList();
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public ProgrammaticAccessStateDto access() {
        sessionUserId();
        return new ProgrammaticAccessStateDto(programmaticAccess.isOn(ProgrammaticAccessSwitch.PERSONAL_TOKENS),
                programmaticAccess.isOn(ProgrammaticAccessSwitch.MCP));
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional
    public CreatedPersonalAccessTokenDto create(CreatePersonalAccessTokenRequest request) {
        Long userId = sessionUserId();
        KanopProperties.Pat limits = properties.auth().pat();
        int days = request.expiresInDays() == null ? limits.defaultDays() : request.expiresInDays();
        if (days > limits.maxDays()) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The expiry cannot exceed " + limits.maxDays() + " days");
        }
        Set<String> scopes = resolveScopes(request.scopes());
        if (scopes.contains(PublicEndpoints.SCIM_SCOPE) && !CurrentUser.require().admin()) {
            throw new ApiRuntimeException(HttpStatus.FORBIDDEN, Code.FORBIDDEN,
                    "Only administrators can ask for the " + PublicEndpoints.SCIM_SCOPE + " scope");
        }
        if (request.projectIds() != null && !request.projectIds().isEmpty()
                && scopes.contains(PublicEndpoints.SCIM_SCOPE)) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "A token with the " + PublicEndpoints.SCIM_SCOPE + " scope cannot be limited to projects");
        }
        List<Project> projects = limitedTo(request.projectIds());
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        if (repository.countActive(userId, now) >= limits.maxActive()) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.TOKEN_LIMIT_REACHED,
                    "At most " + limits.maxActive() + " active tokens are allowed");
        }
        PersonalAccessToken entity = new PersonalAccessToken();
        entity.setUserId(userId);
        entity.setJti(UUID.randomUUID().toString());
        entity.setName(request.name().trim());
        entity.setScopes(String.join(" ", scopes));
        entity.setExpiresAt(now.plus(days, ChronoUnit.DAYS));
        entity.setLevel(request.level() == null ? TokenLevel.WRITE : request.level());
        entity.setProjectsLimited(!projects.isEmpty());
        projects.forEach(project -> entity.getProjectIds().add(project.getId()));
        repository.saveAndFlush(entity);
        auditTrail.record(AuditAction.TOKEN_CREATED, AuditTarget.token(entity.getId(), entity.getName()),
                "scopes: " + entity.getScopes() + ", " + days + " days, " + describe(entity.getLevel(), projects));
        PersonalAccessTokenDto dto = toDto(entity, projects.stream()
                .collect(Collectors.toMap(Project::getId, Function.identity())));
        return CreatedPersonalAccessTokenDto.of(dto, mint(entity, userId, scopes, now));
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional
    public void revoke(Long id) {
        Long userId = sessionUserId();
        PersonalAccessToken token = repository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.TOKEN_NOT_FOUND));
        if (token.getRevokedAt() == null) {
            token.setRevokedAt(Instant.now());
            auditTrail.record(AuditAction.TOKEN_REVOKED, AuditTarget.token(token.getId(), token.getName()));
        }
    }

    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public void revokeAllOf(Long userId) {
        if (!userRepository.existsById(userId)) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.USER_NOT_FOUND);
        }
        int revoked = repository.revokeAll(userId, Instant.now());
        auditTrail.record(AuditAction.TOKENS_REVOKED, AuditTarget.user(userRepository.getReferenceById(userId)),
                revoked + " revoked");
    }

    @Transactional
    void revokeAllInternal(Long userId) {
        repository.revokeAll(userId, Instant.now());
    }

    private String mint(PersonalAccessToken entity, Long userId, Set<String> scopes, Instant issuedAt) {
        String username = userRepository.findById(userId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.USER_NOT_FOUND))
                .getUsername();
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder()
                .issuer(endpoints.issuer())
                .subject(String.valueOf(userId))
                .audience(List.of(endpoints.mcpResource()))
                .id(entity.getJti())
                .issuedAt(issuedAt)
                .expiresAt(entity.getExpiresAt())
                .claim("username", username)
                .claim("scope", List.copyOf(scopes))
                .claim(TOKEN_TYPE_CLAIM, TOKEN_TYPE)
                .claim(PersonalAccessTokenVerifier.LEVEL_CLAIM, entity.getLevel().name().toLowerCase(Locale.ROOT));
        if (entity.isProjectsLimited()) {
            claims.claim(PersonalAccessTokenVerifier.PROJECTS_CLAIM,
                    entity.getProjectIds().stream().sorted().toList());
        }
        return jwtEncoder.encode(JwtEncoderParameters.from(
                JwsHeader.with(SignatureAlgorithm.RS256).build(), claims.build())).getTokenValue();
    }

    // The owner's own rights decide, without the administrator role the limited token will not carry: a project
    // the owner cannot read is reported missing, as everywhere else.
    private List<Project> limitedTo(List<Long> projectIds) {
        if (projectIds == null || projectIds.isEmpty()) {
            return List.of();
        }
        List<Project> projects = new ArrayList<>();
        for (Long id : new LinkedHashSet<>(projectIds)) {
            Project project = projectRepository.findById(id)
                    .filter(found -> projectSecurity.canReadWithoutAdmin(found.getId()))
                    .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PROJECT_NOT_FOUND));
            projects.add(project);
        }
        return projects;
    }

    private static PersonalAccessTokenDto toDto(PersonalAccessToken token, Map<Long, Project> projects) {
        return PersonalAccessTokenDto.of(token, token.getProjectIds().stream()
                .map(projects::get)
                .filter(Objects::nonNull)
                .sorted(Comparator.comparing(Project::getPkey))
                .map(TeamProjectDto::of)
                .toList());
    }

    private static String describe(TokenLevel level, List<Project> projects) {
        return level.name().toLowerCase(Locale.ROOT) + ", " + (projects.isEmpty() ? "all projects"
                : "projects " + projects.stream().map(Project::getPkey).collect(Collectors.joining(" ")));
    }

    private static Set<String> resolveScopes(List<String> requested) {
        if (requested == null || requested.isEmpty()) {
            return Set.of(PublicEndpoints.MCP_SCOPE);
        }
        Set<String> scopes = new LinkedHashSet<>(requested);
        if (!ALLOWED_SCOPES.containsAll(scopes)) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                    "The scopes must be among " + String.join(", ", ALLOWED_SCOPES.stream().sorted().toList()));
        }
        return scopes;
    }

    // A personal access token must never be able to mint, list or revoke tokens.
    private static Long sessionUserId() {
        return BrowserSession.userId("Access tokens can only be managed from a browser session");
    }
}
