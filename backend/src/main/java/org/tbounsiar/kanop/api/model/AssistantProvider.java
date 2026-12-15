// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/** Model provider protocols the assistant speaks. Only Anthropic always needs an API key. */
public enum AssistantProvider {
    OPENAI_COMPATIBLE,
    ANTHROPIC,
    OLLAMA;

    public boolean requiresKey() {
        return this == ANTHROPIC;
    }
}
