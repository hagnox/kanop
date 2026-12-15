// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.engine;

import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.function.UnaryOperator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.tbounsiar.kanop.scripting.ScriptText;

// console.log / stdout of one script run, forwarded line by line to the "kanop.script" logger.
final class ScriptLogStream extends OutputStream {

    private static final Logger LOG = LoggerFactory.getLogger("kanop.script");
    private static final int MAX_LINE = 1000;
    private static final int CARRIAGE_RETURN = 13;

    private final String name;
    private final UnaryOperator<String> mask;
    private final ByteArrayOutputStream line = new ByteArrayOutputStream();

    ScriptLogStream(String name, UnaryOperator<String> mask) {
        this.name = name;
        this.mask = mask;
    }

    @Override
    public void write(int value) {
        if (value == '\n') {
            flushLine();
        } else if (value != CARRIAGE_RETURN && line.size() < MAX_LINE) {
            line.write(value);
        }
    }

    @Override
    public void flush() {
        flushLine();
    }

    @Override
    public void close() {
        flushLine();
    }

    private void flushLine() {
        if (line.size() > 0) {
            LOG.info("[{}] {}", name, ScriptText.clean(mask.apply(line.toString(StandardCharsets.UTF_8)), MAX_LINE));
            line.reset();
        }
    }
}
