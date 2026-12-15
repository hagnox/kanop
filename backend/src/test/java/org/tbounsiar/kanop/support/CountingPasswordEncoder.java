// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.springframework.context.annotation.Primary;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

// The application's encoder, counting the hashes it computes: an encode, or a comparison of a password with a
// stored hash. A comparison without one of them returns at once, which a caller timing the answers would notice.
@Primary
@Component
public class CountingPasswordEncoder implements PasswordEncoder {

    private final PasswordEncoder delegate = PasswordEncoderFactories.createDelegatingPasswordEncoder();
    private final AtomicInteger hashes = new AtomicInteger();
    private final AtomicReference<Runnable> beforeNextEncode = new AtomicReference<>();

    @Override
    public String encode(CharSequence rawPassword) {
        Runnable hook = beforeNextEncode.getAndSet(null);
        if (hook != null) {
            hook.run();
        }
        hashes.incrementAndGet();
        return delegate.encode(rawPassword);
    }

    // Runs once, inside the next encode: a test can change the database between a service's checks and its insert.
    public void beforeNextEncode(Runnable hook) {
        beforeNextEncode.set(hook);
    }

    @Override
    public boolean matches(CharSequence rawPassword, String encodedPassword) {
        if (rawPassword != null && !rawPassword.isEmpty() && encodedPassword != null && !encodedPassword.isEmpty()) {
            hashes.incrementAndGet();
        }
        return delegate.matches(rawPassword, encodedPassword);
    }

    @Override
    public boolean upgradeEncoding(String encodedPassword) {
        return delegate.upgradeEncoding(encodedPassword);
    }

    public void reset() {
        hashes.set(0);
    }

    public int hashes() {
        return hashes.get();
    }
}
