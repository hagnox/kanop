// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

public record EmailChangedEvent(Long userId, String previousEmail) {
}
