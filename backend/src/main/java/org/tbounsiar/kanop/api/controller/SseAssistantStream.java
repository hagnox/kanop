// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import lombok.extern.slf4j.Slf4j;
import org.tbounsiar.kanop.api.service.AssistantStream;
import tools.jackson.databind.json.JsonMapper;

/**
 * Writes assistant events as server-sent events. The headers go out with the first event only. A reader that went
 * away does not stop the turn: what the user confirmed or asked still completes and is stored, the events are lost.
 */
@Slf4j
final class SseAssistantStream implements AssistantStream {

    private final HttpServletResponse response;
    private final JsonMapper jsonMapper;
    private OutputStream output;
    private boolean gone;

    SseAssistantStream(HttpServletResponse response, JsonMapper jsonMapper) {
        this.response = response;
        this.jsonMapper = jsonMapper;
    }

    @Override
    public void send(String event, Object data) {
        if (gone) {
            return;
        }
        try {
            if (output == null) {
                response.setStatus(HttpServletResponse.SC_OK);
                response.setContentType("text/event-stream");
                response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                response.setHeader("Cache-Control", "no-cache");
                response.setHeader("X-Accel-Buffering", "no");
                output = response.getOutputStream();
            }
            output.write(("event: " + event + "\ndata: " + jsonMapper.writeValueAsString(data) + "\n\n")
                    .getBytes(StandardCharsets.UTF_8));
            output.flush();
        } catch (IOException exception) {
            gone = true;
            log.debug("Assistant event stream closed by the reader");
        }
    }
}
