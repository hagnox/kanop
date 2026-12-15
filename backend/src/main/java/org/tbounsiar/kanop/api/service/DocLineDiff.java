// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import com.github.difflib.DiffUtils;
import com.github.difflib.algorithm.myers.MyersDiffWithLinearSpace;
import com.github.difflib.patch.AbstractDelta;
import java.util.ArrayList;
import java.util.List;
import org.tbounsiar.kanop.api.dto.DocDiffLineDto;
import org.tbounsiar.kanop.api.dto.DocDiffLineDto.Kind;

/** Line diff of two page bodies, with the long unchanged runs folded. */
final class DocLineDiff {

    static final int CONTEXT = 3;
    static final int FOLDED_RUN = 2 * CONTEXT;
    // Myers costs O((N+M)*D) and any reader of the project may ask for a diff: past this many lines left after
    // the common start and end, the differing middle is reported as removed then added as a whole.
    static final int MAX_COMPARED_LINES = 5_000;
    // Two bodies at the size limit give hundreds of thousands of lines, tens of MB per answer for any reader: past
    // this many lines the rest of the diff is one OMITTED line with the number of lines left out.
    static final int MAX_RETURNED_LINES = 5_000;

    private DocLineDiff() {
    }

    static List<DocDiffLineDto> compare(String oldText, String newText) {
        return cap(fold(lines(oldText, newText)));
    }

    /**
     * Keeps the first {@link #MAX_RETURNED_LINES} lines and replaces the rest by one OMITTED line whose count is the
     * number of lines left out, a folded run counting as its own lines.
     */
    static List<DocDiffLineDto> cap(List<DocDiffLineDto> lines) {
        if (lines.size() <= MAX_RETURNED_LINES) {
            return lines;
        }
        int omitted = 0;
        for (DocDiffLineDto line : lines.subList(MAX_RETURNED_LINES, lines.size())) {
            omitted += line.kind() == Kind.SKIPPED ? line.count() : 1;
        }
        List<DocDiffLineDto> capped = new ArrayList<>(lines.subList(0, MAX_RETURNED_LINES));
        capped.add(new DocDiffLineDto(Kind.OMITTED, null, null, "", omitted));
        return capped;
    }

    static List<DocDiffLineDto> lines(String oldText, String newText) {
        List<String> oldLines = oldText.lines().toList();
        List<String> newLines = newText.lines().toList();
        int prefix = 0;
        while (prefix < oldLines.size() && prefix < newLines.size()
                && oldLines.get(prefix).equals(newLines.get(prefix))) {
            prefix++;
        }
        int suffix = 0;
        while (suffix < oldLines.size() - prefix && suffix < newLines.size() - prefix
                && oldLines.get(oldLines.size() - 1 - suffix).equals(newLines.get(newLines.size() - 1 - suffix))) {
            suffix++;
        }
        List<String> oldMiddle = oldLines.subList(prefix, oldLines.size() - suffix);
        List<String> newMiddle = newLines.subList(prefix, newLines.size() - suffix);
        List<DocDiffLineDto> result = new ArrayList<>();
        int oldIndex = 0;
        int newIndex = 0;
        while (oldIndex < prefix) {
            result.add(same(oldIndex++, newIndex++, oldLines));
        }
        if (oldMiddle.size() + newMiddle.size() > MAX_COMPARED_LINES) {
            for (String line : oldMiddle) {
                result.add(new DocDiffLineDto(Kind.REMOVED, ++oldIndex, null, line, null));
            }
            for (String line : newMiddle) {
                result.add(new DocDiffLineDto(Kind.ADDED, null, ++newIndex, line, null));
            }
        } else {
            // The linear space algorithm gives an insertion and a deletion at the same place as two deltas, in
            // any order: the changes between two unchanged lines are gathered, removed lines first.
            List<DocDiffLineDto> added = new ArrayList<>();
            for (AbstractDelta<String> delta : DiffUtils.diff(oldMiddle, newMiddle,
                    new MyersDiffWithLinearSpace<String>()).getDeltas()) {
                int start = prefix + delta.getSource().getPosition();
                if (oldIndex < start) {
                    result.addAll(added);
                    added.clear();
                }
                while (oldIndex < start) {
                    result.add(same(oldIndex++, newIndex++, oldLines));
                }
                for (String line : delta.getSource().getLines()) {
                    result.add(new DocDiffLineDto(Kind.REMOVED, ++oldIndex, null, line, null));
                }
                for (String line : delta.getTarget().getLines()) {
                    added.add(new DocDiffLineDto(Kind.ADDED, null, ++newIndex, line, null));
                }
            }
            result.addAll(added);
        }
        while (oldIndex < oldLines.size()) {
            result.add(same(oldIndex++, newIndex++, oldLines));
        }
        return result;
    }

    /**
     * Folds every unchanged run longer than {@link #FOLDED_RUN} lines into one SKIPPED line, keeping
     * {@link #CONTEXT} lines next to each change; a fold that would hide a single line is not worth it.
     */
    static List<DocDiffLineDto> fold(List<DocDiffLineDto> lines) {
        List<DocDiffLineDto> folded = new ArrayList<>();
        int index = 0;
        while (index < lines.size()) {
            if (lines.get(index).kind() != Kind.SAME) {
                folded.add(lines.get(index++));
                continue;
            }
            int end = index;
            while (end < lines.size() && lines.get(end).kind() == Kind.SAME) {
                end++;
            }
            int keepBefore = index > 0 ? CONTEXT : 0;
            int keepAfter = end < lines.size() ? CONTEXT : 0;
            int hidden = end - index - keepBefore - keepAfter;
            if (end - index > FOLDED_RUN && hidden > 1) {
                folded.addAll(lines.subList(index, index + keepBefore));
                folded.add(new DocDiffLineDto(Kind.SKIPPED, null, null, "", hidden));
                folded.addAll(lines.subList(end - keepAfter, end));
            } else {
                folded.addAll(lines.subList(index, end));
            }
            index = end;
        }
        return folded;
    }

    /**
     * Unified diff text of folded and capped lines; a folded run is a {@code @@ N unchanged lines @@} line, the capped
     * end a {@code @@ N more lines not shown @@} line.
     */
    static String unified(String fromLabel, String toLabel, List<DocDiffLineDto> lines) {
        StringBuilder text = new StringBuilder("--- ").append(fromLabel).append('\n')
                .append("+++ ").append(toLabel).append('\n');
        for (DocDiffLineDto line : lines) {
            switch (line.kind()) {
                case SAME -> text.append(' ').append(line.text());
                case ADDED -> text.append('+').append(line.text());
                case REMOVED -> text.append('-').append(line.text());
                case SKIPPED -> text.append("@@ ").append(line.count()).append(" unchanged lines @@");
                case OMITTED -> text.append("@@ ").append(line.count()).append(" more lines not shown @@");
            }
            text.append('\n');
        }
        return text.toString();
    }

    private static DocDiffLineDto same(int oldIndex, int newIndex, List<String> oldLines) {
        return new DocDiffLineDto(Kind.SAME, oldIndex + 1, newIndex + 1, oldLines.get(oldIndex), null);
    }
}
