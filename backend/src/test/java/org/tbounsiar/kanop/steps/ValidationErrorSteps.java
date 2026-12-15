// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import com.jayway.jsonpath.JsonPath;
import io.cucumber.java.en.Then;
import lombok.RequiredArgsConstructor;
import org.tbounsiar.kanop.context.Context;

import static org.assertj.core.api.Assertions.assertThat;

@RequiredArgsConstructor
public class ValidationErrorSteps {

    private final Context context;

    @Then("the MCP tool error field {string} is {string}")
    public void errorField(String path, String expected) throws Exception {
        Object actual = JsonPath.read(body(), "$.result.structuredContent" + path.substring(1));
        assertThat(String.valueOf(actual)).isEqualTo(expected);
    }

    @Then("the MCP tool result text does not contain {string}")
    public void textDoesNotContain(String fragment) throws Exception {
        String text = JsonPath.read(body(), "$.result.content[0].text");
        assertThat(text).doesNotContain(fragment);
    }

    private String body() throws Exception {
        return context.getResult().andReturn().getResponse().getContentAsString();
    }
}
