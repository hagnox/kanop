// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.event.ChangeSource;
import org.tbounsiar.kanop.api.event.CommentAddedEvent;
import org.tbounsiar.kanop.api.event.ItemChange;
import org.tbounsiar.kanop.api.event.ItemChangedEvent;
import org.tbounsiar.kanop.api.event.StateChangeCause;
import org.tbounsiar.kanop.api.event.StoryStateChangedEvent;
import org.tbounsiar.kanop.api.event.TaskStateChangedEvent;
import org.tbounsiar.kanop.api.model.Activity;
import org.tbounsiar.kanop.api.model.ActivityCode;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.repository.ActivityRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Writes the history of stories, tasks and features from the domain events, in the transaction of
 * the change. Field changes are found by comparing the item with the snapshot of its last entry, so
 * the services need no history code.
 */
@Component
@RequiredArgsConstructor
public class ActivityRecorder {

    private static final Map<CommentTargetType, List<String>> TRACKED = Map.of(
            CommentTargetType.STORY, List.of("name", "description", "notes", "type", "featureId", "dependsOnId",
                    "businessValue", "origin", "affectVersion", "color", "effort", "sprintId", "tags"),
            CommentTargetType.TASK, List.of("name", "description", "notes", "type", "storyId", "estimation", "color",
                    "blocked", "responsible", "tags"),
            CommentTargetType.FEATURE, List.of("name", "description", "notes", "type", "color", "businessValue",
                    "releaseId", "tags"));

    private static final Set<String> NUMERIC = Set.of("estimation", "effort", "businessValue");

    private static final TypeReference<Map<String, Object>> ITEM = new TypeReference<>() {
    };
    private static final TypeReference<Map<String, String>> SNAPSHOT = new TypeReference<>() {
    };

    private final ActivityRepository activityRepository;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final JsonMapper jsonMapper;

    @EventListener
    public void onItemChanged(ItemChangedEvent event) {
        Map<String, String> current = tracked(event.type(), event.item());
        switch (event.change()) {
            case CREATED -> save(event.projectId(), event.type(), event.itemId(), event.actorId(),
                    ActivityCode.CREATED, null, null, null, current, null);
            case DELETED -> save(event.projectId(), event.type(), event.itemId(), event.actorId(),
                    ActivityCode.DELETED, null, null, null, null, null);
            case UPDATED -> recordChanges(event, current);
        }
    }

    @EventListener
    public void onStoryState(StoryStateChangedEvent event) {
        save(event.projectId(), CommentTargetType.STORY, event.storyId(), event.actorId(), ActivityCode.STATE,
                "state", name(event.from()), name(event.to()), null, event.cause());
    }

    @EventListener
    public void onTaskState(TaskStateChangedEvent event) {
        save(event.projectId(), CommentTargetType.TASK, event.taskId(), event.actorId(), ActivityCode.STATE,
                "state", name(event.from()), name(event.to()), null, event.cause());
    }

    // A page keeps its own version history; its comments are not written to the activity feed.
    @EventListener
    public void onComment(CommentAddedEvent event) {
        if (event.targetType() == CommentTargetType.DOC_PAGE) {
            return;
        }
        save(event.projectId(), event.targetType(), event.targetId(), event.actorId(), ActivityCode.COMMENTED,
                null, null, null, null, null);
    }

    // Items saved before the history existed have no baseline: the first update only stores one.
    private void recordChanges(ItemChangedEvent event, Map<String, String> current) {
        Map<String, String> previous = activityRepository
                .findFirstByTargetTypeAndTargetIdAndSnapshotIsNotNullOrderByIdDesc(event.type(), event.itemId())
                .map(activity -> jsonMapper.readValue(activity.getSnapshot(), SNAPSHOT))
                .orElse(null);
        if (previous == null) {
            save(event.projectId(), event.type(), event.itemId(), event.actorId(), ActivityCode.UPDATED,
                    null, null, null, current, null);
            return;
        }
        List<String> changed = current.keySet().stream()
                .filter(field -> !sameValue(field, previous.get(field), current.get(field)))
                .toList();
        for (int index = 0; index < changed.size(); index++) {
            String field = changed.get(index);
            boolean last = index == changed.size() - 1;
            save(event.projectId(), event.type(), event.itemId(), event.actorId(), ActivityCode.UPDATED,
                    field, numeric(field, previous.get(field)), current.get(field), last ? current : null, null);
        }
    }

    private void save(Long projectId, CommentTargetType type, Long targetId, Long actorId, ActivityCode code,
                      String field, String oldValue, String newValue, Map<String, String> snapshot,
                      StateChangeCause cause) {
        Activity activity = new Activity();
        activity.setProject(projectRepository.getReferenceById(projectId));
        activity.setTargetType(type);
        activity.setTargetId(targetId);
        activity.setUser(actorId == null ? null : userRepository.getReferenceById(actorId));
        activity.setCode(code);
        activity.setField(field);
        activity.setOldValue(truncate(oldValue));
        activity.setNewValue(truncate(newValue));
        activity.setSnapshot(snapshot == null ? null : jsonMapper.writeValueAsString(snapshot));
        activity.setSource(ChangeSource.current());
        if (cause != null) {
            activity.setCause(cause.kind());
            activity.setCauseLabel(truncate(cause.label()));
        }
        activityRepository.save(activity);
    }

    private Map<String, String> tracked(CommentTargetType type, Object item) {
        Map<String, Object> values = item == null ? Map.of() : jsonMapper.convertValue(item, ITEM);
        Map<String, String> tracked = new LinkedHashMap<>();
        for (String field : TRACKED.get(type)) {
            tracked.put(field, text(values.get(field)));
        }
        return tracked;
    }

    private static String text(Object value) {
        return switch (value) {
            case null -> null;
            case Collection<?> items -> items.isEmpty() ? null
                    : items.stream().map(String::valueOf).collect(Collectors.joining(", "));
            case Map<?, ?> user -> userName(user);
            case Number number -> plainNumber(number.toString());
            default -> String.valueOf(value);
        };
    }

    // A new item's DTO holds the number as sent (3) and a reloaded one the column's scale (3.00):
    // the same value, so neither the comparison nor the text depends on the scale.
    private static boolean sameValue(String field, String previous, String current) {
        if (Objects.equals(previous, current)) {
            return true;
        }
        if (!NUMERIC.contains(field)) {
            return false;
        }
        BigDecimal left = decimal(previous);
        BigDecimal right = decimal(current);
        return left != null && right != null && left.compareTo(right) == 0;
    }

    private static String numeric(String field, String value) {
        return NUMERIC.contains(field) ? plainNumber(value) : value;
    }

    private static String plainNumber(String value) {
        BigDecimal number = decimal(value);
        return number == null ? value : number.stripTrailingZeros().toPlainString();
    }

    private static BigDecimal decimal(String value) {
        if (value == null) {
            return null;
        }
        try {
            return new BigDecimal(value);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String userName(Map<?, ?> user) {
        String name = (Objects.toString(user.get("firstName"), "") + " "
                + Objects.toString(user.get("lastName"), "")).strip();
        return name.isEmpty() ? Objects.toString(user.get("username"), null) : name;
    }

    private static String name(Enum<?> value) {
        return value == null ? null : value.name();
    }

    private static String truncate(String value) {
        return value == null || value.length() <= Activity.MAX_VALUE_LENGTH ? value
                : value.substring(0, Activity.MAX_VALUE_LENGTH - 1) + "…";
    }
}
