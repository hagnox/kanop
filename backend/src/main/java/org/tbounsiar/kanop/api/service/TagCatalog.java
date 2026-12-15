// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.Tag;
import org.tbounsiar.kanop.api.model.Tags;
import org.tbounsiar.kanop.api.repository.TagRepository;

/**
 * Turns the tag names of a story, task or feature request into catalogue tags. Callers are services whose
 * public methods already checked the rights on the item.
 */
@Component
@RequiredArgsConstructor
public class TagCatalog {

    private static final int MAX_CLOSE_NAMES = 5;
    private static final int MAX_DISTANCE = 2;

    private final TagRepository tagRepository;

    /**
     * Replaces the tags of an item when the request carries a list; null keeps them unchanged. Every name must
     * be a global tag or a tag of the project, ignoring case. An archived tag stays on an item that already has
     * it but cannot be added.
     */
    public void replace(Long projectId, Set<Tag> current, List<String> requested) {
        if (requested == null) {
            return;
        }
        Set<String> names = Tags.normalize(requested);
        Map<String, Tag> byKey = byKey(projectId, names);
        List<String> unknown = new ArrayList<>();
        List<String> archived = new ArrayList<>();
        Set<Tag> resolved = new LinkedHashSet<>();
        for (String name : names) {
            Tag tag = byKey.get(Tag.key(name));
            if (tag == null) {
                unknown.add(name);
            } else if (tag.isArchived() && !current.contains(tag)) {
                archived.add(tag.getName());
            } else {
                resolved.add(tag);
            }
        }
        if (!unknown.isEmpty()) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.TAG_UNKNOWN, unknownMessage(projectId, unknown));
        }
        if (!archived.isEmpty()) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.TAG_ARCHIVED,
                    "Archived tags cannot be added: " + String.join(", ", archived));
        }
        current.clear();
        current.addAll(resolved);
    }

    /**
     * The names that may be put on a new item of the project, in the catalogue's spelling: copies and forge
     * imports keep these and drop the rest instead of failing.
     */
    public List<String> usable(Long projectId, Collection<String> names) {
        Map<String, Tag> byKey = byKey(projectId, Tags.normalize(names));
        return Tags.normalize(names).stream()
                .map(name -> byKey.get(Tag.key(name)))
                .filter(tag -> tag != null && !tag.isArchived())
                .map(Tag::getName)
                .toList();
    }

    private Map<String, Tag> byKey(Long projectId, Set<String> names) {
        if (names.isEmpty()) {
            return Map.of();
        }
        Set<String> keys = names.stream().map(Tag::key).collect(Collectors.toSet());
        return tagRepository.findAvailableByKeys(projectId, keys).stream()
                .collect(Collectors.toMap(Tag::getNameKey, Function.identity(), (first, second) -> first));
    }

    private String unknownMessage(Long projectId, List<String> unknown) {
        List<Tag> active = tagRepository.findAvailable(projectId, "%", false);
        StringBuilder message = new StringBuilder("Tags not in the catalogue: ").append(String.join(", ", unknown));
        Set<String> close = new LinkedHashSet<>();
        unknown.forEach(name -> close.addAll(closeNames(name, active)));
        if (!close.isEmpty()) {
            message.append(". Close names: ").append(String.join(", ", close));
        }
        return message.toString();
    }

    static List<String> closeNames(String name, Collection<Tag> tags) {
        String key = Tag.key(name);
        return tags.stream()
                .filter(tag -> isClose(key, tag.getNameKey()))
                .sorted(Comparator.comparingInt((Tag tag) -> distance(key, tag.getNameKey()))
                        .thenComparing(Tag::getNameKey))
                .limit(MAX_CLOSE_NAMES)
                .map(Tag::getName)
                .toList();
    }

    private static boolean isClose(String key, String candidate) {
        return candidate.contains(key) || key.contains(candidate) || distance(key, candidate) <= MAX_DISTANCE;
    }

    private static int distance(String a, String b) {
        int[] previous = new int[b.length() + 1];
        int[] row = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) {
            previous[j] = j;
        }
        for (int i = 1; i <= a.length(); i++) {
            row[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                row[j] = Math.min(Math.min(row[j - 1] + 1, previous[j] + 1), previous[j - 1] + cost);
            }
            int[] swap = previous;
            previous = row;
            row = swap;
        }
        return previous[b.length()];
    }
}
