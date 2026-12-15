// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import java.time.Duration;
import java.util.Collection;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.DocSpaceRole;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.DocSpaceMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.ProjectMemberships;
import org.tbounsiar.kanop.common.ReadOnlyTransaction;
import org.tbounsiar.kanop.config.KanopProperties;

/**
 * Admin flag and merged roles of the users who have a stream open, per project, and the privacy of the projects
 * events are sent for. Each change invalidates only what it concerns: a membership event the user's access, a
 * project event the project's privacy, a change of a project's readers the access of those readers. Entries also
 * expire after {@code kanop.push.membership-ttl}, a bound on any write that would not produce an event. Read and
 * loaded from several threads (dispatcher, opening request, stream writer). The admin flag is read from the user
 * row, not from the principal of the stream (a session keeps the flag of its login); a change seen by a load or
 * by {@link #recheckAdmins} is reported to the listener.
 */
@Component
class ReaderCache {

    /** spaces: the documentation spaces the user is a member of, whatever the role; managed: those they manage. */
    record Access(boolean admin, Map<Long, Set<ProjectRole>> roles, Set<Long> owned, Set<Long> spaces,
                  Set<Long> managed) {

        Set<ProjectRole> rolesIn(Long projectId) {
            return roles.getOrDefault(projectId, Set.of());
        }

        boolean member(Long projectId) {
            return owned.contains(projectId) || roles.containsKey(projectId);
        }
    }

    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final ProjectMemberRepository projectMemberRepository;
    private final ProjectMemberships memberships;
    private final DocSpaceMemberRepository spaceMemberRepository;
    private final ReadOnlyTransaction readOnly;
    private final ExpiringCache<Long, Access> accesses;
    private final ExpiringCache<Long, Boolean> privacy;
    // Survives the invalidations, so the next load can tell that the flag changed.
    private final Map<Long, Boolean> admins = new ConcurrentHashMap<>();
    private volatile Consumer<Long> adminChanged = userId -> {
    };

    ReaderCache(ProjectRepository projectRepository, UserRepository userRepository,
                ProjectMemberRepository projectMemberRepository, ProjectMemberships memberships,
                DocSpaceMemberRepository spaceMemberRepository, ReadOnlyTransaction readOnly,
                KanopProperties properties) {
        this.projectRepository = projectRepository;
        this.userRepository = userRepository;
        this.projectMemberRepository = projectMemberRepository;
        this.memberships = memberships;
        this.spaceMemberRepository = spaceMemberRepository;
        this.readOnly = readOnly;
        Duration ttl = properties.push().membershipTtl();
        this.accesses = new ExpiringCache<>(ttl);
        this.privacy = new ExpiringCache<>(ttl);
    }

    void onAdminChange(Consumer<Long> listener) {
        this.adminChanged = listener;
    }

    Access access(Long userId) {
        return accesses.get(userId, this::load);
    }

    // An unknown (deleted) project counts as private: nobody outside its members gets its events.
    boolean isPrivate(Long projectId) {
        return privacy.get(projectId, id -> readOnly.execute(() ->
                projectRepository.findById(id).map(Project::isPrivateProject).orElse(true)));
    }

    // One query for the users with a stream open: a changed admin flag drops the cached access.
    void recheckAdmins(Collection<Long> userIds) {
        Map<Long, Boolean> current = new HashMap<>();
        readOnly.execute(() -> {
            userRepository.findAllById(userIds).forEach(user -> current.put(user.getId(), user.isAdmin()));
            return null;
        });
        for (Long userId : userIds) {
            if (noteAdmin(userId, current.getOrDefault(userId, false))) {
                accesses.remove(userId);
            }
        }
    }

    void invalidate(Long userId) {
        accesses.remove(userId);
    }

    void forgetPrivacy(Long projectId) {
        privacy.remove(projectId);
    }

    // Whoever read the project before (cached) or reads it now (one query) loads their access again; the other
    // users keep theirs.
    void readersChanged(Long projectId) {
        readOnly.execute(() -> projectMemberRepository.findMemberUserIds(projectId)).forEach(accesses::remove);
        accesses.removeIf(access -> access.member(projectId));
    }

    void invalidateAll() {
        accesses.clear();
        privacy.clear();
    }

    // The user's last stream closed.
    void evict(Long userId) {
        accesses.remove(userId);
        admins.remove(userId);
    }

    // Nobody listens: changes are not turned into events any more, so no event will invalidate what is cached.
    void clear() {
        invalidateAll();
        admins.clear();
    }

    private Access load(Long userId) {
        Access access = readOnly.execute(() -> {
            boolean admin = userRepository.findById(userId).map(User::isAdmin).orElse(false);
            List<Project> projects = projectRepository.findMine(userId);
            Map<Long, Set<ProjectRole>> roles = new HashMap<>();
            memberships.rolesIn(userId, projects).forEach((projectId, set) -> roles.put(projectId,
                    set.isEmpty() ? Set.of() : EnumSet.copyOf(set)));
            Set<Long> owned = new HashSet<>();
            for (Project project : projects) {
                if (project.getOwner().getId().equals(userId)) {
                    owned.add(project.getId());
                }
            }
            return new Access(admin, Map.copyOf(roles), Set.copyOf(owned),
                    Set.copyOf(spaceMemberRepository.findSpaceIds(userId)),
                    Set.copyOf(spaceMemberRepository.findSpaceIdsByRole(userId, DocSpaceRole.MANAGER)));
        });
        noteAdmin(userId, access.admin());
        return access;
    }

    private boolean noteAdmin(Long userId, boolean admin) {
        Boolean previous = admins.put(userId, admin);
        if (previous != null && previous != admin) {
            adminChanged.accept(userId);
            return true;
        }
        return false;
    }
}
