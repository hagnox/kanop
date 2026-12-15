// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

/**
 * Server-sent events of one assistant request. Nothing is sent before the first event, so a refusal raised before
 * it is still an ordinary error answer.
 */
public interface AssistantStream {

    void send(String event, Object data);
}
