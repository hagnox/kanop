// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import java.util.List;
import org.tbounsiar.kanop.api.model.SavedFilter;
import org.tbounsiar.kanop.api.model.StoryType;

/** mine: the caller owns it; editable: the caller may rename, change or delete it. */
public record SavedFilterDto(Long id, String name, boolean shared, Long ownerId, boolean mine, boolean editable,
                             String search, Long featureId, StoryType storyType, String tag, List<Long> creatorIds,
                             Long actorId) {

    public static SavedFilterDto of(SavedFilter filter, Long callerId, boolean editable) {
        return new SavedFilterDto(filter.getId(), filter.getName(), filter.isShared(), filter.getOwner().getId(),
                filter.getOwner().getId().equals(callerId), editable, filter.getSearch(),
                filter.getFeature() == null ? null : filter.getFeature().getId(), filter.getStoryType(),
                filter.getTag(), filter.getCreatorIds().stream().sorted().toList(),
                filter.getActor() == null ? null : filter.getActor().getId());
    }
}
