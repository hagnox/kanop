// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.groups.Tuple.tuple;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.tbounsiar.kanop.api.service.DocSections.Section;

class DocSectionsTest {

    private static final String PAGE = """
            Intro text
            # Guide
            Welcome
            ## Install
            Run it
            ### Linux
            apt
            ## Usage
            Use it
            # Annex
            """;

    @Test
    void aSectionRunsToTheNextHeadingOfTheSameOrAHigherLevel() {
        List<Section> sections = DocSections.sections(PAGE).subList(1, 6);

        assertThat(sections).extracting(Section::heading).containsExactly("Guide", "Install", "Linux", "Usage",
                "Annex");
        assertThat(sections).extracting(Section::level).containsExactly(1, 2, 3, 2, 1);
        assertThat(sections.get(0).text()).isEqualTo("# Guide\nWelcome\n## Install\nRun it\n### Linux\napt\n"
                + "## Usage\nUse it\n");
        assertThat(sections.get(1).text()).isEqualTo("## Install\nRun it\n### Linux\napt\n");
        assertThat(sections.get(2).text()).isEqualTo("### Linux\napt\n");
        assertThat(sections.get(4).text()).isEqualTo("# Annex\n");
        assertThat(PAGE.substring(sections.get(3).start(), sections.get(3).end())).isEqualTo(sections.get(3).text());
    }

    @Test
    void theTextBeforeTheFirstHeadingIsTheIntro() {
        assertThat(DocSections.sections(PAGE).get(0)).isEqualTo(new Section("", 0, "intro", "Intro text\n", 0, 11));
        assertThat(DocSections.sections("No heading\n```\n# code\n```\n")).extracting(Section::anchor,
                Section::text).containsExactly(tuple("intro", "No heading\n```\n# code\n```\n"));
        assertThat(DocSections.sections("Setext\n===\n> # Quoted\n## Real\n")).extracting(Section::anchor)
                .containsExactly("intro", "real");
    }

    @Test
    void aPageStartingWithAHeadingOrBlankLinesHasNoIntro() {
        assertThat(DocSections.sections("# Guide\ntext\n")).extracting(Section::anchor).containsExactly("guide");
        assertThat(DocSections.sections("\n  \n# Guide\n")).extracting(Section::anchor).containsExactly("guide");
        assertThat(DocSections.sections(" \n\n")).isEmpty();
    }

    @Test
    void theIntroIsFoundByItsAnchorOnly() {
        String body = "Before\n# Intro\ntext\n";

        assertThat(DocSections.find(body, "intro")).map(Section::text).contains("Before\n");
        assertThat(DocSections.find(body, "kn-md-intro")).map(Section::text).contains("# Intro\ntext\n");
        assertThat(DocSections.find(body, "")).isEmpty();
        assertThat(DocSections.find("# Intro\n", "intro")).map(Section::level).contains(1);
    }

    @Test
    void headingsInFencedCodeAreText() {
        String body = "# One\n```bash\n# not a heading\n```\n~~~~\n## nor this\n~~~\n~~~~\n  ```\n  # in a list\n  ```\n"
                + "\t```\n# after a tab\n\t```\n## Two\n";

        assertThat(DocSections.sections(body)).extracting(Section::heading).containsExactly("One", "Two");
    }

    @Test
    void onlyTopLevelAtxHeadingsSplit() {
        String body = "#NoSpace\n    # indented code\nSetext\n===\n   ### Three spaces ###\n#\n";

        assertThat(DocSections.sections(body)).extracting(Section::heading, Section::level)
                .containsExactly(tuple("", 0), tuple("Three spaces", 3), tuple("", 1));
    }

    @Test
    void anchorsFollowThePageViewHeadingIds() {
        String body = "# Getting Started!\n# Getting started\n# **Bold** `code` [link](http://x)\n# Été 2026\n"
                + "# ???\n# snake_case -- dash\n# ![logo](logo.png) Kanop\n";

        assertThat(DocSections.sections(body)).extracting(Section::anchor).containsExactly("getting-started",
                "getting-started-1", "bold-code-link", "été-2026", "section", "snakecase----dash", "kanop");
    }

    @Test
    void setextQuotedAndListedHeadingsAreNumberedButDoNotSplit() {
        String body = "Setup\n=====\n> # Setup\n- ## Setup\nSome text\nover two lines\n---\n## Setup\n\n---\n"
                + "a | b\n--- | ---\n";

        List<Section> sections = DocSections.sections(body);

        assertThat(sections).extracting(Section::anchor).containsExactly("intro", "setup-3");
        assertThat(sections.get(1).text()).isEqualTo("## Setup\n\n---\na | b\n--- | ---\n");
    }

    @Test
    void windowsLineEndingsAreKeptInTheText() {
        List<Section> sections = DocSections.sections("# A\r\ntext\r\n# B\r\n");

        assertThat(sections).extracting(Section::text).containsExactly("# A\r\ntext\r\n", "# B\r\n");
    }

    @Test
    void aSectionIsFoundByAnchorThenByHeadingIgnoringCase() {
        String body = "# Setup\none\n# Setup\ntwo\n";

        assertThat(DocSections.find(body, "setup-1")).map(Section::text).contains("# Setup\ntwo\n");
        assertThat(DocSections.find(body, "kn-md-setup-1")).map(Section::text).contains("# Setup\ntwo\n");
        assertThat(DocSections.find(body, " SETUP ")).map(Section::text).contains("# Setup\none\n");
        assertThat(DocSections.find("# Été\n", "%C3%A9t%C3%A9")).isPresent();
        assertThat(DocSections.find(body, "missing")).isEmpty();
    }

    @Test
    void aSectionGoesAfterTheOnlyOccurrenceOfAWholeSection() {
        String body = "Intro\n# A\n## B\ntext\n### C\nc\n## D\n";
        int afterB = body.indexOf("## D");

        assertThat(DocSections.insertionPoint(body, "## B\ntext\n### C\nc\n")).hasValue(afterB);
        assertThat(DocSections.insertionPoint(body, "Intro\n")).hasValue(6);
        assertThat(DocSections.insertionPoint(body, "## D\n")).hasValue(body.length());
        assertThat(DocSections.insertionPoint(body, "")).hasValue(body.length());
        assertThat(DocSections.insertionPoint(body, null)).hasValue(body.length());
        assertThat(DocSections.insert(body, afterB, "## New\n"))
                .isEqualTo("Intro\n# A\n## B\ntext\n### C\nc\n\n## New\n\n## D\n");
        assertThat(DocSections.insert(body, 6, "# New\n")).isEqualTo("Intro\n\n# New\n\n# A\n## B\ntext\n### C\nc\n"
                + "## D\n");
    }

    @Test
    void anAnchorThatIsAbsentRepeatedOrNoLongerAWholeSectionIsRefused() {
        String body = "# A\nsame\n# B\nsame\n```\n# not a heading\n```\n";

        assertThat(DocSections.insertionPoint(body, "# C\n")).isEmpty();
        assertThat(DocSections.insertionPoint(body, "same\n")).isEmpty();
        assertThat(DocSections.insertionPoint(body, "# A\n")).isEmpty();
        assertThat(DocSections.insertionPoint(body, "# B\nsame\n```\n")).isEmpty();
        assertThat(DocSections.insertionPoint("## Install\nRun it\n### Linux\napt\n## Usage\n", "## Install\nRun it\n"))
                .isEmpty();
    }

    @Test
    void anInsertedSectionIsSeparatedByBlankLinesWithTheLineBreaksOfTheBody() {
        assertThat(DocSections.insert("# A\ntext", 8, "## B\n")).isEqualTo("# A\ntext\n\n## B\n");
        assertThat(DocSections.insert("# A\n\n", 5, "## B\n")).isEqualTo("# A\n\n## B\n");
        assertThat(DocSections.insert("", 0, "# B\n")).isEqualTo("# B\n");
        assertThat(DocSections.insert("# A\r\ntext\r\n# B\r\n", 11, "## N\n\nx\r\n"))
                .isEqualTo("# A\r\ntext\r\n\r\n## N\r\n\r\nx\r\n\r\n# B\r\n");
        assertThat(DocSections.insert("# A\r\n\r\n", 7, "## N\n")).isEqualTo("# A\r\n\r\n## N\r\n");
    }

    @Test
    void theMarkdownOfANewSectionIsItsHeadingThenItsText() {
        assertThat(DocSections.markdown(2, " Setup ", "\n\nRun it\n\n")).isEqualTo("## Setup\n\nRun it\n");
        assertThat(DocSections.markdown(6, "Six", null)).isEqualTo("###### Six\n");
        assertThat(DocSections.markdown(1, "One", " \n")).isEqualTo("# One\n");
        assertThat(DocSections.markdown(3, "Code", "    indented\n")).isEqualTo("### Code\n\n    indented\n");
    }

    @Test
    void hashesEndingTheHeadingAreKept() {
        assertThat(DocSections.markdown(2, "Learn C #", null)).isEqualTo("## Learn C \\#\n");
        assertThat(DocSections.markdown(1, "###", null)).isEqualTo("# \\###\n");
        assertThat(DocSections.markdown(1, "C#", null)).isEqualTo("# C#\n");
        assertThat(DocSections.sections(DocSections.markdown(2, "Learn C #", null))).extracting(Section::heading)
                .containsExactly("Learn C #");
    }

    @Test
    void aCodeBlockLeftOpenIsFound() {
        assertThat(DocSections.leavesFenceOpen("```bash\nrun\n")).isTrue();
        assertThat(DocSections.leavesFenceOpen("~~~\n```\n")).isTrue();
        assertThat(DocSections.leavesFenceOpen("```\nrun\n```")).isFalse();
        assertThat(DocSections.leavesFenceOpen("text")).isFalse();
        assertThat(DocSections.leavesFenceOpen(null)).isFalse();
    }

    @Test
    void aFragmentIsReplacedOnlyWhenItOccursOnce() {
        assertThat(DocSections.replaceOnce("a b c", "b", "B")).contains("a B c");
        assertThat(DocSections.replaceOnce("a b b", "b", "B")).isEmpty();
        assertThat(DocSections.replaceOnce("a b c", "x", "B")).isEmpty();
        assertThat(DocSections.replaceOnce("aaa", "aa", "B")).isEmpty();
        assertThat(DocSections.replaceOnce("a b c", "", "B")).isEmpty();
    }
}
