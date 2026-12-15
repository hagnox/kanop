// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Instant;
import java.util.List;
import org.tbounsiar.kanop.api.dto.ForgeIssueDto;
import org.tbounsiar.kanop.api.dto.ImportedStoryDto;
import org.tbounsiar.kanop.api.model.DevLink;
import org.tbounsiar.kanop.scm.ForgeIssue;
import org.tbounsiar.kanop.scm.ForgeIssue.IssueState;

/** The forge texts of an issue on one line and bounded, as listed and as kept on its development link. */
record IssueView(long number, String title, IssueState state, List<String> labels, String authorName,
                 String url, Instant createdAt, Instant updatedAt) {

    static final int MAX_LABEL = 255;
    private static final int MAX_LABELS = 50;

    static IssueView of(ForgeIssue issue) {
        return new IssueView(issue.number(), bounded(issue.title(), DevLink.MAX_TITLE_LENGTH), issue.state(),
                issue.labels().stream().map(IssueStoryDraft::line).filter(name -> !name.isEmpty())
                        .map(name -> IssueStoryDraft.cut(name, MAX_LABEL)).limit(MAX_LABELS).toList(),
                bounded(issue.authorName(), DevLink.MAX_AUTHOR_LENGTH), issue.url(), issue.createdAt(),
                issue.updatedAt());
    }

    ForgeIssueDto toDto(ImportedStoryDto story) {
        return new ForgeIssueDto(number, title, state, labels, authorName, url, createdAt, updatedAt, story);
    }

    private static String bounded(String text, int max) {
        String line = IssueStoryDraft.line(text);
        return line.isEmpty() ? null : IssueStoryDraft.cut(line, max);
    }
}
