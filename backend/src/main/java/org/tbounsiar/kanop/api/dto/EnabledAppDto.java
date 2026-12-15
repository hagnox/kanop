// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** An app enabled in a project. active is always true: kept so that existing API clients read it unchanged. */
public record EnabledAppDto(String id, boolean active) {
}
