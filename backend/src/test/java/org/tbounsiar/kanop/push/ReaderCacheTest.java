// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.push;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.util.unit.DataSize;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.repository.DocSpaceMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectMemberRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.api.service.ProjectMemberships;
import org.tbounsiar.kanop.common.ReadOnlyTransaction;
import org.tbounsiar.kanop.config.KanopProperties;

class ReaderCacheTest {

    private static final Duration HOUR = Duration.ofHours(1);

    private final ProjectRepository projects = mock(ProjectRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final ProjectMemberRepository members = mock(ProjectMemberRepository.class);
    private final ProjectMemberships memberships = mock(ProjectMemberships.class);
    private final DocSpaceMemberRepository spaceMembers = mock(DocSpaceMemberRepository.class);
    private final ReadOnlyTransaction readOnly = mock(ReadOnlyTransaction.class);

    @BeforeEach
    void stubs() {
        when(readOnly.execute(any())).thenAnswer(invocation -> invocation.<Supplier<?>>getArgument(0).get());
        when(users.findById(any())).thenReturn(Optional.empty());
        when(projects.findMine(any())).thenReturn(List.of());
        when(memberships.rolesIn(any(), any())).thenReturn(Map.of());
    }

    private ReaderCache cache(Duration ttl) {
        KanopProperties.Push push = new KanopProperties.Push(true, Duration.ofSeconds(25), Duration.ofMinutes(30),
                Duration.ofSeconds(3), 2000, DataSize.ofMegabytes(8), Duration.ofMinutes(10), 10, 1000, 20, ttl,
                10000, 1000, DataSize.ofMegabytes(1), 20, Duration.ofMinutes(1));
        return new ReaderCache(projects, users, members, memberships, spaceMembers, readOnly,
                new KanopProperties(null, null, null, false, "/", null, null, null, null, push, null));
    }

    private void memberOf(Long userId, Long projectId) {
        when(memberships.rolesIn(eq(userId), any()))
                .thenReturn(Map.of(projectId, EnumSet.of(ProjectRole.TEAM_MEMBER)));
    }

    @Test
    void keepsAnAccessUntilItsUserIsInvalidated() {
        ReaderCache cache = cache(HOUR);
        cache.access(1L);
        cache.access(1L);
        cache.access(2L);
        cache.invalidate(1L);
        cache.access(1L);
        cache.access(2L);
        verify(projects, times(2)).findMine(1L);
        verify(projects, times(1)).findMine(2L);
    }

    // The load read the database before the change that invalidated the user: keeping it would undo the change.
    @Test
    void doesNotKeepALoadOvertakenByAnInvalidation() throws InterruptedException {
        CountDownLatch loading = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        when(projects.findMine(1L)).thenAnswer(invocation -> {
            if (loading.getCount() > 0) {
                loading.countDown();
                release.await();
            }
            return List.of();
        });
        ReaderCache cache = cache(HOUR);
        Thread loader = Thread.ofVirtual().start(() -> cache.access(1L));
        loading.await();
        cache.invalidate(1L);
        release.countDown();
        loader.join();
        cache.access(1L);
        cache.access(1L);
        verify(projects, times(2)).findMine(1L);
    }

    @Test
    void reloadsOnlyTheReadersOfAProjectWhoseReadersChanged() {
        memberOf(1L, 5L);
        memberOf(2L, 6L);
        when(members.findMemberUserIds(5L)).thenReturn(List.of(3L));
        ReaderCache cache = cache(HOUR);
        cache.access(1L);
        cache.access(2L);
        cache.access(3L);
        cache.readersChanged(5L);
        cache.access(1L);
        cache.access(2L);
        cache.access(3L);
        verify(projects, times(2)).findMine(1L);
        verify(projects, times(1)).findMine(2L);
        verify(projects, times(2)).findMine(3L);
    }

    @Test
    void keepsThePrivacyOfAProjectForTheTtlOrUntilForgotten() {
        Project project = mock(Project.class);
        when(project.isPrivateProject()).thenReturn(false);
        when(projects.findById(5L)).thenReturn(Optional.of(project));
        ReaderCache cache = cache(HOUR);
        assertFalse(cache.isPrivate(5L));
        assertFalse(cache.isPrivate(5L));
        verify(projects, times(1)).findById(5L);
        cache.forgetPrivacy(5L);
        cache.isPrivate(5L);
        verify(projects, times(2)).findById(5L);

        ReaderCache expiring = cache(Duration.ZERO);
        expiring.isPrivate(5L);
        expiring.isPrivate(5L);
        verify(projects, times(4)).findById(5L);
        assertTrue(expiring.isPrivate(6L));
    }
}
