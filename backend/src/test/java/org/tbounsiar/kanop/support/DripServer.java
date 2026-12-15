// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HexFormat;

// A local server that answers every connection with a prefix, then one more byte at a fixed pace for a
// bounded time: each read of the client succeeds well within any per-read timeout, so only a deadline
// on the whole exchange stops it.
public final class DripServer implements AutoCloseable {

    // A TLS handshake record header announcing 16 KB, whose content never really comes.
    public static final byte[] TLS_RECORD_HEADER = HexFormat.of().parseHex("1603034000");
    public static final byte[] HTTP_HEADERS = "HTTP/1.1 200 OK\r\nContent-Type: image/png\r\n\r\n"
            .getBytes(StandardCharsets.US_ASCII);

    private static final Duration PACE = Duration.ofMillis(100);
    private static final Duration MAX_DRIP = Duration.ofSeconds(10);

    private final ServerSocket server;
    private final byte[] prefix;

    private DripServer(byte[] prefix) throws IOException {
        this.prefix = prefix;
        this.server = new ServerSocket();
        server.bind(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0));
        Thread.ofVirtual().start(this::accept);
    }

    public static DripServer start(byte[] prefix) throws IOException {
        return new DripServer(prefix);
    }

    public InetSocketAddress address() {
        return new InetSocketAddress(InetAddress.getLoopbackAddress(), server.getLocalPort());
    }

    @Override
    public void close() throws IOException {
        server.close();
    }

    private void accept() {
        while (!server.isClosed()) {
            try {
                Socket socket = server.accept();
                Thread.ofVirtual().start(() -> drip(socket));
            } catch (IOException exception) {
                return;
            }
        }
    }

    private void drip(Socket socket) {
        try (socket; OutputStream out = socket.getOutputStream()) {
            out.write(prefix);
            out.flush();
            long end = System.nanoTime() + MAX_DRIP.toNanos();
            while (System.nanoTime() < end) {
                Thread.sleep(PACE);
                out.write(0);
                out.flush();
            }
        } catch (IOException | InterruptedException exception) {
            // The client gave up: what the tests expect.
        }
    }
}
