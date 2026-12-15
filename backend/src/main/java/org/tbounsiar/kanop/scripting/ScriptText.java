// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting;

import java.util.regex.Pattern;

// Text a script controls (error messages, console lines, reject messages) on its way to the logs, the
// database or an API answer. Control, format (bidi, zero-width) and line separator characters become one
// space, so a script cannot forge log lines, send terminal escapes or reorder what an administrator reads.
public final class ScriptText {

    private static final Pattern UNSAFE = Pattern.compile("[\\p{Cc}\\p{Cf}\\p{Zl}\\p{Zp}]+");

    private ScriptText() {
    }

    // Mask secrets before calling: a cut in the middle of a secret would leave a part of it unmasked.
    public static String clean(String text, int max) {
        if (text == null) {
            return null;
        }
        String cleaned = UNSAFE.matcher(text).replaceAll(" ").strip();
        if (cleaned.length() <= max) {
            return cleaned;
        }
        int end = max - 1;
        if (end > 0 && Character.isHighSurrogate(cleaned.charAt(end - 1))) {
            end--;
        }
        return cleaned.substring(0, end) + "…";
    }
}
