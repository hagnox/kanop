// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.After;
import io.cucumber.java.en.Given;
import java.time.Duration;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationContext;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.util.unit.DataSize;
import org.tbounsiar.kanop.api.service.AttachmentQuota;
import org.tbounsiar.kanop.api.service.DocPageOperations;
import org.tbounsiar.kanop.api.service.DocPages;
import org.tbounsiar.kanop.api.service.ProjectImportValidator;
import org.tbounsiar.kanop.api.service.SearchService;
import org.tbounsiar.kanop.config.LimitsProperties;

/** Lowers one of the KANOP_LIMIT_* values for a scenario; the configured values come back after it. */
@RequiredArgsConstructor
public class LimitsSteps {

    private static final String FIELD = "limits";
    private static final List<Class<?>> HOLDERS = List.of(DocPages.class, DocPageOperations.class,
            AttachmentQuota.class, SearchService.class, ProjectImportValidator.class);

    private final ApplicationContext context;

    private LimitsProperties saved;

    @After
    public void restoreLimits() {
        if (saved != null) {
            set(saved);
            saved = null;
        }
    }

    @Given("the limit {word} is {string}")
    public void limit(String name, String value) {
        LimitsProperties current = context.getBean(LimitsProperties.class);
        if (saved == null) {
            saved = current;
        }
        LimitsProperties base = (LimitsProperties) ReflectionTestUtils.getField(target(DocPages.class), FIELD);
        set(switch (name) {
            case "doc-pages" -> new LimitsProperties(Integer.parseInt(value), base.docVersions(),
                    base.attachmentsPerUser(), base.searchTimeout());
            case "doc-versions" -> new LimitsProperties(base.docPages(), Integer.parseInt(value),
                    base.attachmentsPerUser(), base.searchTimeout());
            case "attachments-per-user" -> new LimitsProperties(base.docPages(), base.docVersions(),
                    DataSize.parse(value), base.searchTimeout());
            // Below the one-second minimum of the configuration: the deadline has passed before the first query.
            case "search-timeout" -> new LimitsProperties(base.docPages(), base.docVersions(),
                    base.attachmentsPerUser(), Duration.parse(value));
            default -> throw new IllegalArgumentException("Unknown limit " + name);
        });
    }

    private void set(LimitsProperties limits) {
        HOLDERS.forEach(type -> ReflectionTestUtils.setField(target(type), FIELD, limits));
    }

    private Object target(Class<?> type) {
        return AopTestUtils.getUltimateTargetObject(context.getBean(type));
    }
}
