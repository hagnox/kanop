// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;
import org.tbounsiar.kanop.config.KanopProperties;
import org.tbounsiar.kanop.push.EventStreamService;

@RestController
@RequestMapping("/api/v1/events")
@RequiredArgsConstructor
public class EventStreamController {

    private final EventStreamService eventStreamService;
    private final KanopProperties properties;

    // 204 when push is off: EventSource stops reconnecting. The header wins over lastEventId: a native
    // EventSource reconnect keeps the original URL but sends the latest id in the header.
    @AccessLevel(TokenLevel.READ)
    @GetMapping(produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public ResponseEntity<SseEmitter> stream(@RequestParam(required = false) List<String> watch,
                                             @RequestParam(required = false) String lastEventId,
                                             @RequestHeader(value = "Last-Event-ID", required = false) String header,
                                             HttpServletRequest request) {
        if (!properties.push().enabled()) {
            return ResponseEntity.noContent().build();
        }
        HttpSession session = request.getSession(false);
        SseEmitter emitter = eventStreamService.open(watch, header != null ? header : lastEventId,
                session == null ? null : session.getId());
        return ResponseEntity.ok().header("X-Accel-Buffering", "no").body(emitter);
    }

    // The request accepts text/event-stream only, so the JSON error body of the API cannot be written: the
    // status alone is sent (EventSource does not read error bodies).
    @ExceptionHandler(ApiRuntimeException.class)
    ResponseEntity<Void> refused(ApiRuntimeException exception) {
        return ResponseEntity.status(exception.getStatus()).build();
    }
}
