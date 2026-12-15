// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.UncheckedIOException;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.StringJoiner;
import java.util.function.BiConsumer;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.dto.AuditEventDto;
import org.tbounsiar.kanop.api.dto.AuditQuery;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.AuditAction;
import tools.jackson.core.JsonGenerator;
import tools.jackson.databind.json.JsonMapper;

/**
 * Writes the filtered audit trail as CSV or JSON, in the order of the list, batch by batch so that memory does not
 * grow with the trail. Administrators only, checked again by {@link AdminAuditService} on every batch.
 */
@Component
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AuditExport {

    public static final int MAX_DOCUMENT_EVENTS = 10_000;
    private static final int BATCH_SIZE = 500;
    private static final String[] COLUMNS = {"id", "occurredAt", "actorId", "actorName", "action", "outcome",
        "targetType", "targetId", "targetLabel", "detail", "ipAddress", "source"};

    private final AdminAuditService audit;
    private final AuditTrail auditTrail;
    private final JsonMapper jsonMapper;
    private final Clock clock;

    public String fileName(AuditExportFormat format) {
        return "kanop-audit-" + LocalDate.now(clock) + "." + format.extension();
    }

    /**
     * The sink is closed only once every event is written: on a failure the document is left unfinished (no
     * closing bracket, nothing flushed) and the exception goes up, so that a cut export never reads as complete.
     */
    public void write(AuditQuery query, AuditExportFormat format, OutputStream out) throws IOException {
        auditTrail.record(AuditAction.AUDIT_EXPORTED, AuditTarget.NONE, describe(query, format));
        Sink sink = format == AuditExportFormat.CSV ? new CsvSink(out) : new JsonSink(out);
        AuditEventDto last = null;
        List<AuditEventDto> batch;
        do {
            batch = audit.after(query, last, BATCH_SIZE);
            for (AuditEventDto event : batch) {
                sink.write(event);
            }
            last = batch.isEmpty() ? last : batch.getLast();
        } while (batch.size() == BATCH_SIZE);
        sink.close();
    }

    private static String describe(AuditQuery query, AuditExportFormat format) {
        StringJoiner detail = new StringJoiner(", ", format + ": ", "");
        detail.setEmptyValue(format + ": all events");
        BiConsumer<String, Object> add = (name, value) -> {
            if (value != null && !value.toString().isBlank()) {
                detail.add(name + " " + value);
            }
        };
        add.accept("from", query.from());
        add.accept("to", query.to());
        add.accept("actor", query.actor());
        add.accept("action", query.action());
        add.accept("outcome", query.outcome());
        return detail.toString();
    }

    /** The whole export as text, for clients that cannot download a file; refused above {@link #MAX_DOCUMENT_EVENTS}. */
    public String document(AuditQuery query, AuditExportFormat format) {
        if (audit.count(query) > MAX_DOCUMENT_EVENTS) {
            throw new ApiRuntimeException(HttpStatus.BAD_REQUEST, Code.EXPORT_TOO_LARGE,
                    "More than " + MAX_DOCUMENT_EVENTS + " events: narrow the period or the filters, or download "
                            + "the export from GET /api/v1/admin/audit-events/export");
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try {
            write(query, format, out);
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
        return out.toString(StandardCharsets.UTF_8);
    }

    static String csvCell(Object value) {
        if (value == null) {
            return "";
        }
        String text = value.toString();
        // A cell a spreadsheet would read as a formula is kept as text: the name typed at a failed sign-in comes
        // from anyone.
        if (!text.isEmpty() && "=+-@\t\r\n".indexOf(text.charAt(0)) >= 0) {
            text = "'" + text;
        }
        if (text.contains(",") || text.contains("\"") || text.contains("\n") || text.contains("\r")) {
            return "\"" + text.replace("\"", "\"\"") + "\"";
        }
        return text;
    }

    private interface Sink {

        void write(AuditEventDto event) throws IOException;

        void close() throws IOException;
    }

    private static final class CsvSink implements Sink {

        private final Writer writer;

        CsvSink(OutputStream out) throws IOException {
            writer = new OutputStreamWriter(out, StandardCharsets.UTF_8);
            line(Arrays.asList((Object[]) COLUMNS));
        }

        @Override
        public void write(AuditEventDto event) throws IOException {
            line(Arrays.asList(event.id(), event.occurredAt(), event.actorId(), event.actorName(), event.action(),
                    event.outcome(), event.targetType(), event.targetId(), event.targetLabel(), event.detail(),
                    event.ipAddress(), event.source()));
        }

        private void line(List<Object> cells) throws IOException {
            writer.write(cells.stream().map(AuditExport::csvCell).collect(Collectors.joining(",")));
            writer.write("\r\n");
        }

        @Override
        public void close() throws IOException {
            writer.close();
        }
    }

    private final class JsonSink implements Sink {

        private final JsonGenerator generator;

        JsonSink(OutputStream out) {
            generator = jsonMapper.createGenerator(out);
            generator.writeStartArray();
        }

        @Override
        public void write(AuditEventDto event) {
            generator.writePOJO(event);
        }

        @Override
        public void close() {
            generator.writeEndArray();
            generator.close();
        }
    }
}
