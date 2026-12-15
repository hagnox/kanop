// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import org.tbounsiar.kanop.api.model.User;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import java.time.Instant;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUsername(String username);

    Optional<User> findByEmail(String email);

    boolean existsByUsername(String username);

    boolean existsByEmail(String email);

    Optional<User> findByExternalId(String externalId);

    boolean existsByAdminTrue();

    // Administrators who can sign in: enabled, with the registration complete.
    String ACTIVE_ADMINISTRATOR = "u.admin = true and u.enabled = true and u.registrationPending = false";

    // Row locks on the active administrators: two administrators revoking each other at the same moment are
    // serialized, so the second one sees the first change and at least one administrator is left.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where " + ACTIVE_ADMINISTRATOR + " order by u.id")
    List<User> lockActiveAdministrators();

    @Query("select u from User u where " + ACTIVE_ADMINISTRATOR + " order by u.id")
    List<User> findActiveAdministrators();

    @Query("select count(u) from User u where " + ACTIVE_ADMINISTRATOR)
    long countActiveAdministrators();

    // u shares a team (owner or member row) or a project (team of the project, or a project row) with :me.
    String SHARES_WORK_WITH_ME = """
            (exists (select 1 from Team t
                     where (t.owner = u or exists (select 1 from TeamMember a where a.team = t and a.user = u))
                       and (t.owner.id = :me
                            or exists (select 1 from TeamMember b where b.team = t and b.user.id = :me)))
             or exists (select 1 from Project p join p.team pt
                        where (pt.owner = u
                               or exists (select 1 from TeamMember a where a.team = pt and a.user = u)
                               or exists (select 1 from ProjectMember m where m.project = p and m.user = u))
                          and (pt.owner.id = :me
                               or exists (select 1 from TeamMember b where b.team = pt and b.user.id = :me)
                               or exists (select 1 from ProjectMember n where n.project = p and n.user.id = :me))))
            """;

    // Everyone for an administrator; otherwise the people :me works with, plus the exact username so that
    // anyone can still be invited by name. The exact match comes first so the limit never drops it.
    @Query("""
            select u from User u
            where u.enabled = true and u.registrationPending = false
              and (lower(u.username) = :exact
                   or ((lower(u.username) like :pattern escape '\\'
                        or lower(u.firstName) like :pattern escape '\\'
                        or lower(u.lastName) like :pattern escape '\\')
                       and (:everyone = true or u.id = :me or
            """ + SHARES_WORK_WITH_ME + """
            )))
            order by case when lower(u.username) = :exact then 0 else 1 end, u.username
            """)
    List<User> search(@Param("pattern") String pattern, @Param("exact") String exact, @Param("me") Long me,
                      @Param("everyone") boolean everyone, Pageable pageable);

    @Query("select count(u) > 0 from User u where u.id = :userId and " + SHARES_WORK_WITH_ME)
    boolean sharesWork(@Param("userId") Long userId, @Param("me") Long me);

    @Query("""
            select u from User u
            where (:enabled is null or u.enabled = :enabled)
              and (:pending is null or u.registrationPending = :pending)
              and (:pattern is null
                   or lower(u.username) like :pattern escape '\\'
                   or lower(u.email) like :pattern escape '\\'
                   or lower(u.firstName) like :pattern escape '\\'
                   or lower(u.lastName) like :pattern escape '\\')
            """)
    Page<User> searchAll(@Param("pattern") String pattern, @Param("enabled") Boolean enabled,
                         @Param("pending") Boolean pending, Pageable pageable);

    // A pending account older than :before that nobody gave a place in a team or a project, nor the administrator
    // right; anything else that could point to it (comments, tasks...) needs a sign-in, which a pending account
    // never had.
    String EXPIRED_PENDING = """
            u.registrationPending = true and u.admin = false and u.createdAt < :before
              and not exists (select 1 from Team t where t.owner = u)
              and not exists (select 1 from TeamMember m where m.user = u)
              and not exists (select 1 from ProjectMember m where m.user = u)
            """;

    @Query("select u.id from User u where " + EXPIRED_PENDING)
    List<Long> findExpiredPending(@Param("before") Instant before);

    // The conditions are checked again by the delete itself: an account activated or given a role since it was
    // listed stays.
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("delete from User u where u.id = :id and " + EXPIRED_PENDING)
    int deleteExpiredPending(@Param("id") Long id, @Param("before") Instant before);

    // Leaves the version alone: simultaneous logins and an account edit in progress (admin form, profile, photo)
    // never conflict over the last login time (User has dynamic updates).
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            update User u
            set u.lastLoginAt = :loggedInAt
            where u.id = :id
            """)
    int recordSuccessfulLogin(@Param("id") Long id, @Param("loggedInAt") Instant loggedInAt);
}
