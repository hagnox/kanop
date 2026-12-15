// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.tbounsiar.kanop.api.model.NotesFormat;

class NotesRendererTest {

    private static final Map<String, String> VALUES = Map.of(
            "story.name", "<img src=x onerror=alert(1)> \"a\" & 'b'",
            "story.url", "https://kanop.test/p_1/backlog?story=2&x=1");

    @Test
    void escapesHtmlValuesButNotTheTemplate() {
        String text = NotesRenderer.render("<li><a href=\"{story.url}\">{story.name}</a></li>", VALUES,
                Set.of("story.url"), NotesFormat.HTML);
        assertThat(text).isEqualTo("<li><a href=\"https://kanop.test/p_1/backlog?story=2&amp;x=1\">"
                + "&lt;img src=x onerror=alert(1)&gt; &quot;a&quot; &amp; &#39;b&#39;</a></li>");
    }

    @Test
    void escapesMarkdownMarkupInValuesAndKeepsKanopLinks() {
        String text = NotesRenderer.render("- [{story.name}]({story.url})",
                Map.of("story.name", "[click](http://evil) *x* _y_ `z` # | \\", "story.url", "https://k/p_1"),
                Set.of("story.url"), NotesFormat.MARKDOWN);
        assertThat(text).isEqualTo("- [\\[click\\](http://evil) \\*x\\* \\_y\\_ \\`z\\` \\# \\| \\\\](https://k/p_1)");
    }

    @Test
    void keepsUnknownPlaceholdersAndDollarSignsAsTyped() {
        String text = NotesRenderer.render("{story.name} {story.unknown} {notaplaceholder}",
                Map.of("story.name", "cost $1 \\0"), Set.of(), NotesFormat.HTML);
        assertThat(text).isEqualTo("cost $1 \\0 {story.unknown} {notaplaceholder}");
    }
}
