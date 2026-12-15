// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.springframework.stereotype.Component;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.model.AuditAction;
import org.tbounsiar.kanop.api.model.ProgrammaticAccessSettings;
import org.tbounsiar.kanop.api.model.ProgrammaticAccessSource;
import org.tbounsiar.kanop.api.model.ProgrammaticAccessSwitch;
import org.tbounsiar.kanop.api.repository.ProgrammaticAccessSettingsRepository;
import org.tbounsiar.kanop.auth.token.PublicEndpoints;
import org.tbounsiar.kanop.config.ProgrammaticAccessProperties;

/**
 * State of the programmatic access switches, read by the security chains on every bearer and MCP request (not
 * secured: it runs before anyone is authenticated). Changes go through {@link AdminProgrammaticAccessService}.
 */
@Component
public class ProgrammaticAccess {

    public static final String MCP_DISABLED_MESSAGE = "The MCP server is disabled by the administrator";

    private final ProgrammaticAccessSettingsRepository repository;
    private final AuditTrail auditTrail;
    private final TransactionTemplate transaction;
    private final TransactionTemplate newTransaction;
    private volatile ProgrammaticAccessProperties configuration;

    public ProgrammaticAccess(ProgrammaticAccessSettingsRepository repository, AuditTrail auditTrail,
                              PlatformTransactionManager transactionManager,
                              ProgrammaticAccessProperties configuration) {
        this.repository = repository;
        this.auditTrail = auditTrail;
        this.transaction = new TransactionTemplate(transactionManager);
        this.newTransaction = new TransactionTemplate(transactionManager);
        newTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.configuration = configuration;
    }

    // Deny by default: without its row (written by the migration) every switch is off.
    public boolean isOn(ProgrammaticAccessSwitch access) {
        return !forcedOff(access)
                && repository.findFirstByOrderByIdAsc().map(settings -> settings.enabled(access)).orElse(false);
    }

    public boolean forcedOff(ProgrammaticAccessSwitch access) {
        return configuration.forcesOff(access);
    }

    /** An OAuth client asking for the MCP scope (kanop-mcp, registered or not) is an MCP client. */
    public boolean servesMcp(RegisteredClient client) {
        return client != null && client.getScopes().contains(PublicEndpoints.MCP_SCOPE);
    }

    public boolean closedTo(RegisteredClient client) {
        return servesMcp(client) && !isOn(ProgrammaticAccessSwitch.MCP);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void applyConfigurationAtStart() {
        applyConfiguration(configuration);
    }

    /**
     * Takes the configuration lock into account. A lock that appears or goes away changes what a switch the
     * administrator left on does, so it is audited once, with the configuration as its source.
     */
    public void applyConfiguration(ProgrammaticAccessProperties newConfiguration) {
        configuration = newConfiguration;
        transaction.executeWithoutResult(status -> repository.findFirstByOrderByIdAsc().ifPresent(settings -> {
            for (ProgrammaticAccessSwitch access : ProgrammaticAccessSwitch.values()) {
                boolean forced = newConfiguration.forcesOff(access);
                if (forced != settings.forcedOff(access)) {
                    settings.setForcedOff(access, forced);
                    if (settings.enabled(access)) {
                        audit(access, !forced, ProgrammaticAccessSource.CONFIG);
                    }
                }
            }
        }));
    }

    ProgrammaticAccessSettings settings() {
        return repository.findFirstByOrderByIdAsc().orElseGet(() -> {
            createMissingRow();
            return repository.findFirstByOrderByIdAsc().orElseThrow();
        });
    }

    // In a transaction of its own, so that losing the race on the single-row constraint to a concurrent first
    // change leaves the caller's transaction usable: the caller then reads the row the other one wrote.
    private void createMissingRow() {
        ProgrammaticAccessSettings created = new ProgrammaticAccessSettings();
        for (ProgrammaticAccessSwitch access : ProgrammaticAccessSwitch.values()) {
            created.setForcedOff(access, forcedOff(access));
        }
        try {
            newTransaction.executeWithoutResult(status -> repository.saveAndFlush(created));
        } catch (DataIntegrityViolationException alreadyCreated) {
            // The concurrent change created it.
        }
    }

    void set(ProgrammaticAccessSettings settings, ProgrammaticAccessSwitch access, boolean enabled,
             ProgrammaticAccessSource source) {
        if (settings.enabled(access) != enabled) {
            settings.setEnabled(access, enabled);
            audit(access, enabled, source);
        }
    }

    private void audit(ProgrammaticAccessSwitch access, boolean on, ProgrammaticAccessSource source) {
        auditTrail.record(on ? AuditAction.PROGRAMMATIC_ACCESS_TURNED_ON : AuditAction.PROGRAMMATIC_ACCESS_TURNED_OFF,
                AuditTarget.access(access), "source: " + source);
    }
}
