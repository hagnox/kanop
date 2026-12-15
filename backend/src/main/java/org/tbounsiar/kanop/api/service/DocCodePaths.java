// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;

/**
 * Path patterns of a page linked to code, relative to the repository root and case-sensitive like git. A pattern
 * without wildcard is a file or a folder (src/auth matches src/auth and everything below it); * matches within one
 * folder, ** any number of folders, zero included (src/auth/** or **&#47;*.sql), ? one character.
 */
public final class DocCodePaths {

    private DocCodePaths() {
    }

    /** The patterns in a canonical form (no leading ./ or /, no trailing /, / separators), duplicates removed. */
    public static List<String> normalize(Collection<String> patterns) {
        Set<String> result = new LinkedHashSet<>();
        for (String raw : patterns) {
            String path = raw.strip().replace('\\', '/').replaceAll("/{2,}", "/");
            while (path.startsWith("./")) {
                path = path.substring(2);
            }
            path = path.replaceAll("^/+|/+$", "");
            if (path.isEmpty() || List.of(path.split("/")).contains("..") || List.of(path.split("/")).contains(".")) {
                throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.VALIDATION_ERROR,
                        "A path is relative to the repository root, without . or .. segments: " + raw.strip());
            }
            result.add(path);
        }
        return List.copyOf(result);
    }

    /** True when one of the files (repository paths as the forge gives them) matches one of the patterns. */
    public static boolean touches(List<String> patterns, Collection<String> files) {
        return files.stream().anyMatch(file -> patterns.stream().anyMatch(pattern -> matches(pattern, file)));
    }

    // Patterns are written by project members and run on the delivery worker: matched by dynamic programming over
    // folders and a single-backtrack scan within a folder, never by a backtracking regex.
    static boolean matches(String pattern, String file) {
        if (pattern.chars().noneMatch(c -> c == '*' || c == '?')) {
            return file.equals(pattern) || file.startsWith(pattern + "/");
        }
        String[] wanted = pattern.split("/");
        String[] path = file.split("/");
        boolean[] next = new boolean[path.length + 1];
        next[path.length] = true;
        for (int i = wanted.length - 1; i >= 0; i--) {
            boolean[] current = new boolean[path.length + 1];
            boolean anyDepth = wanted[i].equals("**");
            for (int j = path.length; j >= 0; j--) {
                current[j] = anyDepth
                        ? next[j] || (j < path.length && current[j + 1])
                        : j < path.length && next[j + 1] && segmentMatches(wanted[i], path[j]);
            }
            next = current;
        }
        return next[0];
    }

    // * (or ** inside a name) matches any run of characters of one folder name, ? one character.
    private static boolean segmentMatches(String pattern, String name) {
        int p = 0;
        int n = 0;
        int star = -1;
        int resume = 0;
        while (n < name.length()) {
            if (p < pattern.length() && (pattern.charAt(p) == '?' || pattern.charAt(p) == name.charAt(n))) {
                p++;
                n++;
            } else if (p < pattern.length() && pattern.charAt(p) == '*') {
                star = p++;
                resume = n;
            } else if (star >= 0) {
                p = star + 1;
                n = ++resume;
            } else {
                return false;
            }
        }
        while (p < pattern.length() && pattern.charAt(p) == '*') {
            p++;
        }
        return p == pattern.length();
    }
}
