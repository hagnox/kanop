// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common;

import java.util.function.Supplier;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Runs work in a read-only transaction: a new one on the background threads, which have none. */
@Component
public class ReadOnlyTransaction {

    private final TransactionTemplate template;

    public ReadOnlyTransaction(PlatformTransactionManager transactionManager) {
        this.template = new TransactionTemplate(transactionManager);
        this.template.setReadOnly(true);
    }

    public <T> T execute(Supplier<T> work) {
        return template.execute(status -> work.get());
    }
}
