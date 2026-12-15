// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scm;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.function.IntFunction;
import tools.jackson.databind.JsonNode;

/** Reads the paged file list of a pull or merge request, the same loop for every forge. */
final class ChangedFiles {

    /** Diffs come with some lists (GitHub patches, GitLab diffs), so a page may be larger than other answers. */
    static final int MAX_PAGE_BYTES = 8 * 1_048_576;

    private ChangedFiles() {
    }

    /**
     * Asks pages from 1 until one has fewer than pageSize entries or maxFiles paths were read; fields name the path
     * fields of an entry (new path first, then the old path of a rename).
     */
    static List<String> collect(int pageSize, int maxFiles, IntFunction<JsonNode> page, String... fields) {
        Set<String> paths = new LinkedHashSet<>();
        for (int number = 1; paths.size() < maxFiles; number++) {
            JsonNode entries = page.apply(number);
            if (entries == null || !entries.isArray()) {
                break;
            }
            for (JsonNode entry : entries) {
                for (String field : fields) {
                    String path = PayloadSupport.text(entry, field);
                    if (path != null && !path.isBlank() && paths.size() < maxFiles) {
                        paths.add(path);
                    }
                }
            }
            if (entries.size() < pageSize) {
                break;
            }
        }
        return List.copyOf(paths);
    }
}
