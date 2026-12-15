// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.tbounsiar.kanop.api.dto.AuditEventDto;
import org.tbounsiar.kanop.api.dto.AuditQuery;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.AuditOutcome;
import org.tbounsiar.kanop.support.TestClock;
import tools.jackson.databind.json.JsonMapper;

class AuditExportTest {

    private static final AuditQuery ALL = new AuditQuery(null, null, null, null, null);
    private static final List<AuditEventDto> FULL_BATCH = IntStream.range(0, 500)
            .mapToObj(i -> new AuditEventDto((long) i, Instant.parse("2027-03-01T08:00:00Z"), null, "root",
                    AuditAction.SCRIPTS_RELOADED, AuditOutcome.SUCCESS, null, null, null, "event " + i, null, null))
            .toList();

    private final AdminAuditService audit = mock(AdminAuditService.class);
    private final AuditTrail auditTrail = mock(AuditTrail.class);
    private final AuditExport export = new AuditExport(audit, auditTrail, JsonMapper.builder().build(),
            new TestClock());

    @Test
    void aJsonExportThatFailsPartwayIsLeftWithoutItsClosingBracket() {
        String written = failOnSecondBatch(AuditExportFormat.JSON);
        assertThat(written).startsWith("[").contains("\"event 0\"").doesNotEndWith("]");
    }

    @Test
    void aCsvExportThatFailsPartwayIsNotFlushedToItsEnd() {
        String written = failOnSecondBatch(AuditExportFormat.CSV);
        assertThat(written).doesNotContain("event 499");
    }

    @Test
    void anExportIsRecordedWithItsFormatAndFilters() throws Exception {
        when(audit.after(any(), any(), anyInt())).thenReturn(List.of());
        export.write(new AuditQuery(null, null, " ", AuditAction.SIGN_IN, null), AuditExportFormat.CSV,
                new ByteArrayOutputStream());
        verify(auditTrail).record(AuditAction.AUDIT_EXPORTED, AuditTarget.NONE, "CSV: action SIGN_IN");
        export.write(ALL, AuditExportFormat.JSON, new ByteArrayOutputStream());
        verify(auditTrail).record(AuditAction.AUDIT_EXPORTED, AuditTarget.NONE, "JSON: all events");
    }

    @Test
    void aCellASpreadsheetWouldReadAsAFormulaIsKeptAsText() {
        assertThat(List.of("=1+1", "+1", "-1 day", "@sum", "\tx", "\rx", "\nx").stream().map(AuditExport::csvCell))
                .containsExactly("'=1+1", "'+1", "'-1 day", "'@sum", "'\tx", "\"'\rx\"", "\"'\nx\"");
        assertThat(AuditExport.csvCell("a,\"b\"")).isEqualTo("\"a,\"\"b\"\"\"");
        assertThat(AuditExport.csvCell(null)).isEmpty();
    }

    private String failOnSecondBatch(AuditExportFormat format) {
        when(audit.after(eq(ALL), isNull(), anyInt())).thenReturn(FULL_BATCH);
        when(audit.after(eq(ALL), eq(FULL_BATCH.getLast()), anyInt()))
                .thenThrow(new IllegalStateException("database gone"));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        assertThatThrownBy(() -> export.write(ALL, format, out)).hasMessage("database gone");
        return out.toString(StandardCharsets.UTF_8);
    }
}
