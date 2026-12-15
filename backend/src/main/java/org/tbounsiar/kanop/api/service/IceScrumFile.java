// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.dto.ImportIssue;
import org.tbounsiar.kanop.api.dto.ImportMessage;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.MemberData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.UserData;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.model.ProjectRole;

/**
 * What {@link IceScrumParser} read from an iceScrum export, still as the text of its elements: values are converted
 * and references resolved by {@link IceScrumMapper} once the whole file is read, so the order of elements in the file
 * does not matter. Every list is counted as it grows and refused past the limits of a Kanop export, so a crafted file
 * cannot fill the memory before the validator sees it.
 */
final class IceScrumFile {

    String version;
    Map<String, String> project = Map.of();
    Map<String, String> preferences = Map.of();
    Map<String, String> team;
    Long teamOwnerId;
    final Map<Long, UserData> users = new LinkedHashMap<>();
    final Map<String, Long> userByUid = new HashMap<>();
    final Map<Long, String> uidByUser = new HashMap<>();
    final List<MemberData> members = new ArrayList<>();
    final Map<String, Long> releaseIds = new HashMap<>();
    final Map<String, Long> sprintIds = new HashMap<>();
    final List<RawRelease> releases = new ArrayList<>();
    final List<RawSprint> sprints = new ArrayList<>();
    final Map<Integer, Long> featureRelease = new HashMap<>();
    final Map<Integer, Map<String, String>> features = new LinkedHashMap<>();
    final Map<Integer, String> actors = new TreeMap<>();
    final List<RawStory> stories = new ArrayList<>();
    final List<RawTask> tasks = new ArrayList<>();
    final List<RawTest> acceptanceTests = new ArrayList<>();
    final List<RawComment> comments = new ArrayList<>();
    final List<RawAttachment> attachments = new ArrayList<>();
    private final Map<Dropped, Integer> dropped = new LinkedHashMap<>();
    private long syntheticUserId = -1;

    // The same code with the same values is one warning with a count.
    private record Dropped(ImportIssue code, List<Object> params) {
    }

    /**
     * Counts something not imported, or changed on the way, for the preview warnings; {@code params}: names and
     * values, alternately, beside the count.
     */
    void dropped(ImportIssue code, Object... params) {
        dropped.merge(new Dropped(code, List.of(params)), 1, Integer::sum);
    }

    List<ImportMessage> droppedWarnings() {
        List<ImportMessage> warnings = new ArrayList<>();
        dropped.forEach((what, count) -> {
            Map<String, Object> params = new LinkedHashMap<>();
            params.put("count", count);
            for (int index = 0; index + 1 < what.params().size(); index += 2) {
                params.put((String) what.params().get(index), what.params().get(index + 1));
            }
            warnings.add(ImportMessage.of(what.code(), params));
        });
        return warnings;
    }

    /** Adds an item to one of the lists, refused past {@link ProjectExportDocument#MAX_ITEMS}. */
    <T> void add(List<T> list, T item, String name) {
        checkRoom(list.size(), ProjectExportDocument.MAX_ITEMS, name);
        list.add(item);
    }

    <K, V> void put(Map<K, V> map, K key, V value, String name) {
        if (!map.containsKey(key)) {
            checkRoom(map.size(), ProjectExportDocument.MAX_ITEMS, name);
        }
        map.put(key, value);
    }

    private static void checkRoom(int size, int max, String name) {
        if (size >= max) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.IMPORT_INVALID,
                    "The iceScrum export holds more than " + max + " " + name + ": Kanop imports " + max + " at most");
        }
    }

    void role(Long user, ProjectRole role) {
        add(members, new MemberData(user, null, role), "project members");
    }

    /** Adds a user once per uid and answers its id: the user's {@code <id>}, which comments and files refer to. */
    Long user(String uid, Long id, UserData data) {
        Long known = uid == null ? null : userByUid.get(uid);
        if (known != null) {
            return known;
        }
        checkRoom(users.size(), ProjectExportDocument.MAX_USERS, "users");
        Long userId = id == null || id <= 0 || users.containsKey(id) ? syntheticUserId() : id;
        users.put(userId, new UserData(userId, data.username(), data.email(), data.firstName(), data.lastName()));
        if (uid != null) {
            userByUid.put(uid, userId);
            uidByUser.put(userId, uid);
        }
        return userId;
    }

    private long syntheticUserId() {
        while (users.containsKey(syntheticUserId)) {
            syntheticUserId--;
        }
        return syntheticUserId--;
    }

    Long userOfUid(String uid) {
        return uid == null ? null : userByUid.get(uid);
    }

    /** A new Kanop id for a release of the file; a second release with the same id gets its own. */
    long releaseId(String id) {
        return timeboxId(releaseIds, releases.size(), id, "releases");
    }

    /** A new Kanop id for a sprint; tasks refer to a sprint by its file id, which then means the first one. */
    long sprintId(String id) {
        return timeboxId(sprintIds, sprints.size(), id, "sprints");
    }

    // Ids follow the order of the file (the parser adds each release or sprint right after reading it), so they are
    // unique whatever the file ids are.
    private long timeboxId(Map<String, Long> ids, int read, String id, String name) {
        checkRoom(read, ProjectExportDocument.MAX_ITEMS, name);
        long next = read + 1L;
        if (id != null && ids.putIfAbsent(id, next) != null) {
            dropped(ImportIssue.ICESCRUM_DUPLICATE_IDS, "list", name);
        }
        return next;
    }

    record RawRelease(long id, Map<String, String> fields) {
    }

    record RawSprint(long id, long releaseId, Map<String, String> fields) {
    }

    record RawStory(int uid, Long sprintId, Map<String, String> fields, Map<String, String> refs,
                    Set<Integer> actors, Set<String> followers) {
    }

    record RawTask(int uid, Integer storyUid, String sprint, Long enclosingSprint, Map<String, String> fields,
                   Map<String, String> refs) {
    }

    record RawTest(int uid, int storyUid, Map<String, String> fields, String creator) {
    }

    record RawComment(CommentTargetType type, int targetUid, Map<String, String> fields) {
    }

    record RawAttachment(String id, AttachmentTargetType type, long target, Map<String, String> fields) {
    }
}
