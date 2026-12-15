// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import io.cucumber.java.en.When;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.AuditEvent;
import org.tbounsiar.kanop.api.model.AuditOutcome;
import org.tbounsiar.kanop.api.repository.AuditEventRepository;
import org.tbounsiar.kanop.api.service.AuditRetention;

@RequiredArgsConstructor
public class AuditSteps {

    private final AuditEventRepository repository;
    private final AuditRetention retention;

    // Two events share each second, so that paging must also order by id within a time.
    @Given("{int} audit events {word} by {string} were recorded on {string}")
    public void recorded(int count, String action, String actor, String day) {
        Instant start = Instant.parse(day + "T08:00:00Z");
        List<AuditEvent> events = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            AuditEvent event = new AuditEvent();
            event.setOccurredAt(start.plusSeconds(i / 2));
            event.setActorName(actor);
            event.setAction(AuditAction.valueOf(action));
            event.setOutcome(AuditOutcome.SUCCESS);
            event.setDetail("event " + i);
            events.add(event);
        }
        repository.saveAll(events);
    }

    @When("the audit purge runs")
    public void purge() {
        retention.purge();
    }
}
