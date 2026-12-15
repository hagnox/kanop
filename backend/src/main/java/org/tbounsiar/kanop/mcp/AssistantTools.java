// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.mcp;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.AssistantSettingsDto;
import org.tbounsiar.kanop.api.dto.AssistantSettingsRequest;
import org.tbounsiar.kanop.api.model.AssistantProvider;
import org.tbounsiar.kanop.api.model.AssistantUsagePeriod;
import org.tbounsiar.kanop.api.model.AssistantUsageUnit;
import org.tbounsiar.kanop.api.service.AssistantSettingsService;

// The provider API key is a secret and the consent a decision of the administrator in person: both are given
// through REST (and the settings page to come), never through a tool.
@Component
@RequiredArgsConstructor
public class AssistantTools {

    private final ToolSupport support;
    private final AssistantSettingsService assistant;

    @McpTool(name = "get_assistant_settings", description = "Administrators only. Get the model provider of the built-in assistant: provider (OPENAI_COMPATIBLE, ANTHROPIC or OLLAMA), baseUrl, model, apiKeyStored (whether an API key is stored; the key itself is never returned), enabled, consent (origin, givenAt, givenBy: the administrator's consent to send project content to that scheme://host[:port], null without one), allowedProjectIds (empty: every project), usageCap (null: no cap), usageUnit (REQUESTS or TOKENS), usagePeriod (DAY, WEEK or MONTH) and usage (used in the current period, periodStart, resetsAt).",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public Object getAssistantSettings() {
        return support.call(assistant::get);
    }

    @McpTool(name = "update_assistant_settings", description = "Destructive: administrators only. Change the model provider of the built-in assistant; omitted fields keep their value. Neither the API key nor the consent can be given here: an administrator gives them through the REST API. A new provider or a base URL on another host deletes the stored API key, and another scheme, host or port withdraws the consent. Enabling needs a provider, base URL and model, an API key for ANTHROPIC, and a consent for the base URL's scheme, host and port (ASSISTANT_CONSENT_REQUIRED otherwise). A new usage unit or period starts the usage count again. Every change is recorded in the audit log.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = false, destructiveHint = true, idempotentHint = true, openWorldHint = false))
    public Object updateAssistantSettings(
            @McpToolParam(description = "OPENAI_COMPATIBLE, ANTHROPIC or OLLAMA", required = false) AssistantProvider provider,
            @McpToolParam(description = "Base URL of the provider API, e.g. https://api.openai.com/v1, https://api.anthropic.com, http://localhost:11434", required = false) String baseUrl,
            @McpToolParam(description = "Model name, as the provider calls it", required = false) String model,
            @McpToolParam(description = "Turn the assistant on or off", required = false) Boolean enabled,
            @McpToolParam(description = "Ids of the projects the assistant may work in; an empty list allows every project", required = false) List<Long> allowedProjectIds,
            @McpToolParam(description = "Usage cap of the instance per period, in usageUnit; 0 removes the cap", required = false) Long usageCap,
            @McpToolParam(description = "REQUESTS or TOKENS", required = false) AssistantUsageUnit usageUnit,
            @McpToolParam(description = "DAY, WEEK or MONTH", required = false) AssistantUsagePeriod usagePeriod) {
        return support.call(() -> {
            AssistantSettingsDto current = assistant.get();
            return assistant.update(support.validated(new AssistantSettingsRequest(
                    ToolSupport.keep(provider, current.provider()),
                    ToolSupport.keep(baseUrl, current.baseUrl()),
                    ToolSupport.keep(model, current.model()),
                    null,
                    ToolSupport.keep(enabled, current.enabled()),
                    null,
                    ToolSupport.keep(allowedProjectIds, current.allowedProjectIds()),
                    ToolSupport.zeroClears(usageCap, current.usageCap()),
                    ToolSupport.keep(usageUnit, current.usageUnit()),
                    ToolSupport.keep(usagePeriod, current.usagePeriod()))));
        });
    }

    @McpTool(name = "test_assistant_connection", description = "Administrators only. Check that the stored provider settings work: Kanop asks the provider whether it takes the stored API key and knows the model, without sending any project content. Answers ok, outcome (OK, UNREACHABLE, TIMEOUT, TLS_FAILED, INVALID_ANSWER, REDIRECTED, AUTH_REFUSED, NOT_FOUND, MODEL_NOT_OFFERED, CLIENT_ERROR or SERVER_ERROR), providerStatus (the provider's HTTP status, null without an answer) and providerCode (the provider's short error code, only for a provider on a public address). ASSISTANT_NOT_CONFIGURED when the provider, base URL, model or a needed API key is missing.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = true))
    public Object testAssistantConnection() {
        return support.call(assistant::testConnection);
    }
}
