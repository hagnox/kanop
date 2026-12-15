// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.bridge;

import org.graalvm.polyglot.Context;
import org.graalvm.polyglot.Value;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure;
import org.tbounsiar.kanop.scripting.engine.ScriptFailure.Reason;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.NullNode;

// Data crosses the sandbox boundary as JSON text only: scripts never hold Java objects other than
// the bridge. The JSON functions are captured before any script code runs, so a script replacing
// the globals cannot intercept them.
public final class JsonCodec {

    static final int MAX_JSON_CHARS = 1024 * 1024;

    private final JsonMapper mapper;
    private final Value parse;
    private final Value stringify;

    public JsonCodec(Context context, JsonMapper mapper) {
        this.mapper = mapper;
        this.parse = context.eval("js", "JSON.parse");
        this.stringify = context.eval("js", "JSON.stringify");
    }

    public Value toScript(Object value) {
        String json = mapper.writeValueAsString(value);
        if (json.length() > MAX_JSON_CHARS) {
            throw new ScriptFailure(Reason.HOST_ERROR, "VALUE_TOO_LARGE");
        }
        return parse.execute(json);
    }

    public JsonNode fromScript(Value value) {
        if (value == null || value.isNull()) {
            return NullNode.getInstance();
        }
        Value text = stringify.execute(value);
        if (text.isNull()) {
            return NullNode.getInstance();
        }
        String json = text.asString();
        if (json.length() > MAX_JSON_CHARS) {
            throw new ScriptFailure(Reason.INVALID_OUTPUT, "Value larger than 1 MB");
        }
        try {
            return mapper.readTree(json);
        } catch (JacksonException exception) {
            throw new ScriptFailure(Reason.INVALID_OUTPUT, "Value is not JSON");
        }
    }

    public JsonMapper mapper() {
        return mapper;
    }
}
