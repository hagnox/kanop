// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.io.FilterReader;
import java.io.IOException;
import java.io.Reader;

/** iceScrum wrote characters XML 1.0 does not allow; like iceScrum's own importer, they become spaces. */
final class XmlCharacters extends FilterReader {

    XmlCharacters(Reader in) {
        super(in);
    }

    @Override
    public int read() throws IOException {
        int c = super.read();
        return c < 0 || allowed((char) c) ? c : ' ';
    }

    @Override
    public int read(char[] buffer, int offset, int length) throws IOException {
        int count = super.read(buffer, offset, length);
        for (int index = offset; index < offset + Math.max(count, 0); index++) {
            if (!allowed(buffer[index])) {
                buffer[index] = ' ';
            }
        }
        return count;
    }

    private static boolean allowed(char c) {
        return c == 0x9 || c == 0xA || c == 0xD || (c >= 0x20 && c <= 0xD7FF) || Character.isSurrogate(c)
                || (c >= 0xE000 && c <= 0xFFFD);
    }
}
