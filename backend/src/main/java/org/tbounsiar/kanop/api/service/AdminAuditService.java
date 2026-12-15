// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.persistence.criteria.Predicate;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.AuditEventDto;
import org.tbounsiar.kanop.api.dto.AuditQuery;
import org.tbounsiar.kanop.api.dto.AuditSettingsDto;
import org.tbounsiar.kanop.api.dto.PageDto;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.AuditEvent;
import org.tbounsiar.kanop.api.repository.AuditEventRepository;

@Service
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminAuditService {

    private static final Sort NEWEST_FIRST = Sort.by(Sort.Order.desc("occurredAt"), Sort.Order.desc("id"));

    private final AuditEventRepository repository;
    private final AuditRetention retention;
    private final AuditTrail auditTrail;
    private final Clock clock;

    @Transactional(readOnly = true)
    public PageDto<AuditEventDto> list(AuditQuery query, int page, int size) {
        return PageDto.of(repository.findAll(matching(query), PageRequests.of(page, size, NEWEST_FIRST)),
                AuditEventDto::of);
    }

    public AuditSettingsDto settings() {
        return new AuditSettingsDto(retention.days());
    }

    @Transactional
    public AuditSettingsDto updateSettings(AuditSettingsDto request) {
        int before = retention.days();
        if (before != request.retentionDays()) {
            retention.setDays(request.retentionDays());
            auditTrail.record(AuditAction.AUDIT_SETTINGS_UPDATED, AuditTarget.NONE,
                    "retention: " + before + " -> " + request.retentionDays() + " days");
        }
        return new AuditSettingsDto(request.retentionDays());
    }

    @Transactional(readOnly = true)
    public long count(AuditQuery query) {
        return repository.count(matching(query));
    }

    /**
     * The next events of the list order after {@code last} (from the start when null). Keyset paging keeps a long
     * export consistent while new events are written, where an offset would shift.
     */
    @Transactional(readOnly = true)
    public List<AuditEventDto> after(AuditQuery query, AuditEventDto last, int size) {
        Specification<AuditEvent> spec = last == null ? matching(query) : matching(query).and(olderThan(last));
        return repository.findAll(spec, PageRequest.of(0, size, NEWEST_FIRST)).map(AuditEventDto::of).getContent();
    }

    private static Specification<AuditEvent> olderThan(AuditEventDto last) {
        return (root, criteria, builder) -> builder.or(
                builder.lessThan(root.get("occurredAt"), last.occurredAt()),
                builder.and(builder.equal(root.get("occurredAt"), last.occurredAt()),
                        builder.lessThan(root.get("id"), last.id())));
    }

    private Specification<AuditEvent> matching(AuditQuery query) {
        return (root, criteria, builder) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (query.from() != null) {
                predicates.add(builder.greaterThanOrEqualTo(root.get("occurredAt"),
                        query.from().atStartOfDay(clock.getZone()).toInstant()));
            }
            if (query.to() != null) {
                predicates.add(builder.lessThan(root.get("occurredAt"),
                        query.to().plusDays(1).atStartOfDay(clock.getZone()).toInstant()));
            }
            if (query.actor() != null && !query.actor().isBlank()) {
                predicates.add(builder.equal(builder.lower(root.get("actorName")),
                        query.actor().strip().toLowerCase(Locale.ROOT)));
            }
            if (query.action() != null) {
                predicates.add(builder.equal(root.get("action"), query.action()));
            }
            if (query.outcome() != null) {
                predicates.add(builder.equal(root.get("outcome"), query.outcome()));
            }
            return builder.and(predicates.toArray(Predicate[]::new));
        };
    }
}
