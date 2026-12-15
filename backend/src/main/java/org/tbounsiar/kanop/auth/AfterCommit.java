// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth;

import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Runs an action on in-memory security state (browser sessions, OAuth authorizations), or sends a mail carrying a
 * secret, once the account change that causes it is committed: neither can be rolled back with the transaction.
 * Runs at once outside a transaction.
 * Never call it from an after-commit callback: an action registered then would not run.
 */
public final class AfterCommit {

    private AfterCommit() {
    }

    public static void run(Runnable action) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            action.run();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                action.run();
            }
        });
    }
}
