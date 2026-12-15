// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.Tag;

public record TagDto(Long id, String name, String color, String description, Scope scope, Long projectId,
                     boolean archived) {

    public enum Scope { GLOBAL, PROJECT }

    public static TagDto of(Tag tag) {
        return new TagDto(tag.getId(), tag.getName(), tag.getColor(), tag.getDescription(),
                tag.isGlobal() ? Scope.GLOBAL : Scope.PROJECT, tag.isGlobal() ? null : tag.getProject().getId(),
                tag.isArchived());
    }
}
