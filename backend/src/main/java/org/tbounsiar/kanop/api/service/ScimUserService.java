// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.AdminUserDto;
import org.tbounsiar.kanop.api.dto.CreateUserRequest;
import org.tbounsiar.kanop.api.dto.ScimListResponse;
import org.tbounsiar.kanop.api.dto.ScimMeta;
import org.tbounsiar.kanop.api.dto.ScimSchemas;
import org.tbounsiar.kanop.api.dto.ScimUser;
import org.tbounsiar.kanop.api.dto.UpdateUserRequest;
import org.tbounsiar.kanop.api.exception.ScimException;
import org.tbounsiar.kanop.api.model.Team;
import org.tbounsiar.kanop.api.model.TeamMember;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.TeamMemberRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.config.KanopProperties;
import tools.jackson.databind.JsonNode;

// SCIM Users on top of the administration of accounts: every write goes through AdminUserService as the token's
// administrator, so the account rules, the audit records, the end of sessions and tokens on a disable stay in one
// place. Accounts are never deleted: DELETE disables, like active=false.
@Service
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class ScimUserService {

    static final String RESOURCE_TYPE = "User";
    static final String ENDPOINT = "/Users";
    private static final Set<String> FILTERS = Set.of("userName", "externalId");

    private final UserRepository userRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final AdminUserService adminUsers;
    private final RequestValidator validator;
    private final KanopProperties properties;

    @Transactional(readOnly = true)
    public ScimListResponse<ScimUser> list(String filter, Integer startIndex, Integer count) {
        ScimFilter criterion = ScimFilter.parse(filter, ScimSchemas.USER, FILTERS);
        ScimPage page = ScimPage.of(startIndex, count, Sort.by("id"));
        if (criterion == null) {
            Page<User> users = userRepository.findAll(page);
            List<ScimUser> resources = page.count() == 0 ? List.of() : users.map(this::resource).getContent();
            return ScimListResponse.of(users.getTotalElements(), page.startIndex(), resources);
        }
        Optional<User> match = criterion.attribute().equals("userName")
                ? userRepository.findByUsername(criterion.lowercaseValue())
                : userRepository.findByExternalId(criterion.value());
        List<ScimUser> resources = page.startIndex() > 1 || page.count() == 0
                ? List.of() : match.map(this::resource).stream().toList();
        return ScimListResponse.of(match.isPresent() ? 1 : 0, page.startIndex(), resources);
    }

    @Transactional(readOnly = true)
    public ScimUser get(String id) {
        return resource(find(id));
    }

    @Transactional
    public ScimUser create(JsonNode body) {
        ScimUserAttributes attributes = ScimUserAttributes.fromResource(body, null);
        requireUsableUserName(attributes.userName);
        requireFreeExternalId(attributes.externalId, null);
        AdminUserDto created = adminUsers.create(validator.validated(new CreateUserRequest(attributes.userName,
                attributes.email, attributes.givenName, attributes.familyName, null)));
        return save(created.id(), attributes);
    }

    @Transactional
    public ScimUser replace(String id, JsonNode body) {
        User user = find(id);
        ScimUserAttributes attributes = ScimUserAttributes.fromResource(body, ScimUserAttributes.of(user));
        requireManaged(user, attributes.email);
        return update(user.getId(), attributes);
    }

    @Transactional
    public ScimUser patch(String id, JsonNode body) {
        User user = find(id);
        ScimUserAttributes attributes = ScimUserAttributes.of(user);
        ScimPatchOperation.parse(body).forEach(attributes::apply);
        requireManaged(user, attributes.email);
        return update(user.getId(), attributes);
    }

    @Transactional
    public void delete(String id) {
        User user = find(id);
        if (!user.isProvisioned() && !user.isAdmin() && !user.isEnabled()) {
            return;
        }
        requireManaged(user, user.getEmail());
        user.setProvisioned(true);
        userRepository.saveAndFlush(user);
        adminUsers.setEnabled(user.getId(), false);
    }

    // A directory object holding the username of a Kanop account would otherwise move that account's e-mail and take
    // it over by a password reset. So the directory manages only the accounts it created, or adopts an enabled one
    // whose e-mail it already knows, and never an administrator.
    private static void requireManaged(User user, String email) {
        if (user.isAdmin()) {
            throw ScimException.forbidden("User " + user.getId()
                    + " is an administrator: administrator accounts are managed in Kanop, not by the directory");
        }
        if (!user.isProvisioned() && (!user.isActive() || email == null || !email.equalsIgnoreCase(user.getEmail()))) {
            throw ScimException.forbidden("User " + user.getId() + " was not created by the directory: the directory"
                    + " takes it over only while it is enabled and with the e-mail address it already has");
        }
    }

    private ScimUser update(Long id, ScimUserAttributes attributes) {
        requireUsableUserName(attributes.userName);
        requireFreeExternalId(attributes.externalId, id);
        adminUsers.update(id, validator.validated(new UpdateUserRequest(attributes.userName, attributes.email,
                attributes.givenName, attributes.familyName)));
        return save(id, attributes);
    }

    // The account service may detach the entity (an e-mail change clears the persistence context), and disabling
    // runs bulk updates: the external id is flushed on a freshly loaded entity before that.
    private ScimUser save(Long id, ScimUserAttributes attributes) {
        User user = find(id);
        user.setExternalId(attributes.externalId);
        user.setProvisioned(true);
        userRepository.saveAndFlush(user);
        if (attributes.active != null && attributes.active != user.isEnabled()) {
            adminUsers.setEnabled(id, attributes.active);
        }
        return resource(find(id));
    }

    // Usernames are nicknames ([A-Za-z0-9._-]): an e-mail address, the default userName of Entra ID and Okta, is
    // refused with the way out, since the directory shows this detail in its provisioning log.
    private static void requireUsableUserName(String userName) {
        if (userName != null && userName.contains("@")) {
            throw ScimException.badRequest(ScimException.INVALID_VALUE, "userName " + userName
                    + " is refused: Kanop usernames hold letters, digits, dots, dashes and underscores only;"
                    + " map userName to the user's nickname in the directory");
        }
    }

    private void requireFreeExternalId(String externalId, Long ownId) {
        if (externalId != null) {
            ScimException.requireUnused(userRepository.findByExternalId(externalId).map(User::getId), ownId,
                    "externalId " + externalId + " is already used by another account");
        }
    }

    private User find(String id) {
        return ScimPaths.id(id).flatMap(userRepository::findById)
                .orElseThrow(() -> ScimException.notFound(RESOURCE_TYPE + " " + id + " not found"));
    }

    private User find(Long id) {
        return find(String.valueOf(id));
    }

    // The groups a directory manages for the account; rows added by hand are not the directory's.
    private List<ScimMeta.Reference> groups(User user) {
        return teamMemberRepository.findManagedBy(TeamMember.SCIM_SOURCE, user.getId()).stream()
                .map(TeamMember::getTeam)
                .filter(Team::isProvisioned)
                .sorted(Comparator.comparing(Team::getId))
                .map(team -> new ScimMeta.Reference(String.valueOf(team.getId()),
                        ScimPaths.location(properties.publicBaseUrl(), ScimGroupService.ENDPOINT, team.getId()),
                        team.getName()))
                .toList();
    }

    private ScimUser resource(User user) {
        String fullName = user.getFirstName() + " " + user.getLastName();
        return new ScimUser(List.of(ScimSchemas.USER), String.valueOf(user.getId()), user.getExternalId(),
                user.getUsername(), new ScimUser.Name(user.getFirstName(), user.getLastName(), fullName), fullName,
                List.of(new ScimUser.Email(user.getEmail(), "work", true)), user.isEnabled(), groups(user),
                new ScimMeta(RESOURCE_TYPE, user.getCreatedAt(), user.getUpdatedAt(),
                        ScimPaths.location(properties.publicBaseUrl(), ENDPOINT, user.getId())));
    }
}
