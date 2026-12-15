// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common.net;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.common.net.RemoteFetchException.Reason;

// The address check shared by every outbound call (SSO pictures, forges, kanop.http): the host is
// resolved once, every address it resolves to must be allowed, and the caller connects to the returned
// address itself (PinnedHttp), so a second DNS answer cannot redirect the call (no DNS rebinding).
@Component
public class AddressGuard implements DisposableBean {

    // PUBLIC: the public internet only. INTERNAL: also the operator's own networks (a host the
    // configuration declares internal); never link-local, multicast or reserved ranges.
    public enum Scope {
        PUBLIC, INTERNAL;

        boolean allows(InetAddress address) {
            return PublicAddresses.isPublic(address) || (this == INTERNAL && PublicAddresses.isInternal(address));
        }
    }

    private final HostResolver resolver;
    // The JDK resolver has no timeout of its own: lookups run here and are abandoned at the deadline.
    private final ExecutorService lookups = Executors.newVirtualThreadPerTaskExecutor();

    public AddressGuard(HostResolver resolver) {
        this.resolver = resolver;
    }

    // host as in a URI (an IPv6 literal in brackets); deadline is a System.nanoTime() value. A name
    // answering both an allowed and a refused address is refused.
    public InetAddress resolve(String host, Scope scope, long deadline) throws RemoteFetchException {
        List<InetAddress> addresses = lookup(host, deadline);
        if (addresses.isEmpty()) {
            throw new RemoteFetchException(Reason.UNRESOLVED);
        }
        if (!addresses.stream().allMatch(scope::allows)) {
            throw new RemoteFetchException(Reason.NOT_PUBLIC);
        }
        return addresses.getFirst();
    }

    @Override
    public void destroy() {
        lookups.shutdownNow();
    }

    private List<InetAddress> lookup(String host, long deadline) throws RemoteFetchException {
        long left = deadline - System.nanoTime();
        if (left <= 0) {
            throw new RemoteFetchException(Reason.TIMEOUT);
        }
        CompletableFuture<List<InetAddress>> lookup = CompletableFuture.supplyAsync(() -> {
            try {
                return resolver.resolve(host);
            } catch (UnknownHostException exception) {
                throw new CompletionException(exception);
            }
        }, lookups);
        try {
            return lookup.get(left, TimeUnit.NANOSECONDS);
        } catch (TimeoutException exception) {
            lookup.cancel(true);
            throw new RemoteFetchException(Reason.TIMEOUT);
        } catch (ExecutionException exception) {
            throw new RemoteFetchException(Reason.UNRESOLVED);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new RemoteFetchException(Reason.TIMEOUT);
        }
    }
}
