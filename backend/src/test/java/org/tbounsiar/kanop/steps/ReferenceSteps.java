// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import com.jayway.jsonpath.JsonPath;
import io.cucumber.java.en.Then;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.tbounsiar.kanop.assistant.AssistantToolbox;
import org.tbounsiar.kanop.context.Context;

import static org.assertj.core.api.Assertions.assertThat;

@RequiredArgsConstructor
public class ReferenceSteps {

    private final Context context;
    private final AssistantToolbox toolbox;

    @Then("the MCP tool {string} parameter {string} accepts an integer or a string")
    public void parameterTakesReferences(String tool, String parameter) throws Exception {
        String body = context.getResult().andReturn().getResponse().getContentAsString();
        List<Object> types = JsonPath.read(body,
                "$.result.tools[?(@.name=='" + tool + "')].inputSchema.properties." + parameter + ".type");
        assertThat(types).containsExactly(List.of("integer", "string"));
    }

    @Then("the assistant offers the tool {string} with the parameter {string} of type {string}")
    public void assistantParameterType(String tool, String parameter, String type) {
        String schema = toolbox.tools().get(tool).getToolDefinition().inputSchema();
        assertThat((Object) JsonPath.read(schema, "$.properties." + parameter + ".type")).isEqualTo(type);
    }
}
