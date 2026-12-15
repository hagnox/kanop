// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.Then;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.tbounsiar.kanop.api.model.Tag;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.TagRepository;

import static org.assertj.core.api.Assertions.assertThat;

@RequiredArgsConstructor
public class TagSteps {

    private final TagRepository tagRepository;
    private final ProjectRepository projectRepository;
    private final JdbcTemplate jdbc;

    @Given("the project {string} has the tags {string}")
    public void projectTags(String key, String names) {
        for (String name : names.split(",")) {
            Tag tag = new Tag();
            tag.setProject(projectRepository.findByPkey(key).orElseThrow());
            tag.setName(name.strip());
            tag.setColor(Tag.PALETTE.getFirst());
            tagRepository.save(tag);
        }
    }

    @Given("the global tag {string} exists")
    public void globalTag(String name) {
        Tag tag = new Tag();
        tag.setName(name);
        tag.setColor(Tag.PALETTE.getFirst());
        tagRepository.save(tag);
    }

    @Given("the tag {string} is archived")
    public void archived(String name) {
        assertThat(jdbc.update("update tag set archived = true where name = ?", name)).isEqualTo(1);
    }

    @Given("the {word} {string} is tagged {string}")
    public void tagged(String type, String itemName, String names) {
        for (String name : names.split(",")) {
            assertThat(jdbc.update("insert into " + type + "_tag (" + type + "_id, tag_id) select i.id, t.id from "
                    + type + " i join tag t on t.project_id = i.project_id or t.project_id is null"
                    + " where i.name = ? and t.name = ?", itemName, name.strip())).isEqualTo(1);
        }
    }

    @Then("the {word} {string} carries the tags {string}")
    public void carries(String type, String itemName, String expected) {
        List<String> names = jdbc.queryForList("select t.name from " + type + "_tag l join tag t on t.id = l.tag_id"
                + " join " + type + " i on i.id = l." + type + "_id where i.name = ? order by t.name_key",
                String.class, itemName);
        assertThat(String.join(", ", names)).isEqualTo(expected);
    }
}
