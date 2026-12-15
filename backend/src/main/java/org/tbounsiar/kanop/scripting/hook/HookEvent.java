// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.hook;

// A domain event in hook terms: name is "<entity>.<event>", item the DTO when the publisher had it.
record HookEvent(String name, String entity, Long projectId, Long entityId, Object item, Long actorId, String from,
                 String to) {
}
