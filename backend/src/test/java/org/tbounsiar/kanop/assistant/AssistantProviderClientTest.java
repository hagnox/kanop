// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.assistant;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.tbounsiar.kanop.api.dto.AssistantConnectionResultDto.Outcome;
import tools.jackson.databind.json.JsonMapper;

class AssistantProviderClientTest {

    private final JsonMapper json = JsonMapper.builder().build();

    @Test
    void theProviderCodeIsTheShortCodeOrTypeOfTheError() {
        assertThat(AssistantProviderClient.providerCode(json.readTree(
                "{\"error\": {\"code\": \"invalid_api_key\", \"type\": \"invalid_request_error\", \"message\": \"x\"}}")))
                .isEqualTo("invalid_api_key");
        assertThat(AssistantProviderClient.providerCode(json.readTree(
                "{\"type\": \"error\", \"error\": {\"type\": \"authentication_error\", \"message\": \"x\"}}")))
                .isEqualTo("authentication_error");
    }

    @Test
    void freeTextNeverPassesAsAProviderCode() {
        assertThat(AssistantProviderClient.providerCode(json.readTree("{\"error\": \"model 'x' not found\"}"))).isNull();
        assertThat(AssistantProviderClient.providerCode(json.readTree(
                "{\"error\": {\"code\": \"Incorrect API key provided: sk-abc\"}}"))).isNull();
        assertThat(AssistantProviderClient.providerCode(json.readTree("{\"error\": {\"code\": 401}}"))).isNull();
        assertThat(AssistantProviderClient.providerCode(null)).isNull();
    }

    @Test
    void statusesAreClassified() {
        assertThat(AssistantProviderClient.outcome(301)).isEqualTo(Outcome.REDIRECTED);
        assertThat(AssistantProviderClient.outcome(401)).isEqualTo(Outcome.AUTH_REFUSED);
        assertThat(AssistantProviderClient.outcome(403)).isEqualTo(Outcome.AUTH_REFUSED);
        assertThat(AssistantProviderClient.outcome(404)).isEqualTo(Outcome.NOT_FOUND);
        assertThat(AssistantProviderClient.outcome(400)).isEqualTo(Outcome.CLIENT_ERROR);
        assertThat(AssistantProviderClient.outcome(502)).isEqualTo(Outcome.SERVER_ERROR);
    }

    @Test
    void theConsentOriginKeepsSchemeHostAndANonDefaultPort() {
        assertThat(AssistantProviderClient.origin(AssistantProviderClient.normalizeBaseUrl("HTTPS://API.Example.test:443/v1/")))
                .isEqualTo("https://api.example.test");
        assertThat(AssistantProviderClient.origin(AssistantProviderClient.normalizeBaseUrl("http://127.0.0.1:11434/x")))
                .isEqualTo("http://127.0.0.1:11434");
    }
}
