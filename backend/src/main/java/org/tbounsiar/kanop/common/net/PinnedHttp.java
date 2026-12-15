// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.common.net;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;
import javax.net.ssl.SNIHostName;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.common.net.RemoteFetchException.Reason;

// One HTTP/1.1 exchange with an address checked by the caller. The JDK HTTP clients resolve the host name
// themselves, so they cannot be held to that address: this connects a socket to it, runs TLS for the host
// name when the scheme is https (SNI and certificate verification as usual), sends one request with
// "Connection: close" and reads the answer. A watchdog closes the socket at the deadline, so DNS aside,
// nothing (connect, TLS handshake, headers, body) can outlast it, however slowly the server drips bytes.
@Component
public class PinnedHttp implements DisposableBean {

    // body may be null; header names and values are checked before anything is sent.
    public record Request(String method, URI uri, Map<String, String> headers, byte[] body) {
    }

    // Header names in lower case, first value only; body is empty when the answer has none.
    public record Response(int status, Map<String, String> headers, byte[] body) {

        public String header(String name) {
            return headers.get(name);
        }
    }

    private static final int MAX_HEADER_BYTES = 32 * 1024;
    private static final int MAX_CHUNK_LINE_BYTES = 1024;
    private static final Pattern TOKEN = Pattern.compile("[!#$%&'*+.^_`|~0-9A-Za-z-]+");
    // Headers that frame the message or the connection are Kanop's to set.
    private static final Set<String> RESTRICTED = Set.of("host", "content-length", "transfer-encoding", "connection",
            "expect", "upgrade", "te", "trailer", "keep-alive", "proxy-connection");

    private final ScheduledExecutorService watchdog;

    public PinnedHttp() {
        ScheduledThreadPoolExecutor executor = new ScheduledThreadPoolExecutor(1, runnable -> {
            Thread thread = new Thread(runnable, "kanop-http-deadline");
            thread.setDaemon(true);
            return thread;
        });
        executor.setRemoveOnCancelPolicy(true);
        this.watchdog = executor;
    }

    public Response send(InetSocketAddress target, Request request, int maxBytes, Duration timeout)
            throws IOException, RemoteFetchException {
        byte[] head = requestHead(request);
        long deadline = System.nanoTime() + timeout.toNanos();
        AtomicBoolean expired = new AtomicBoolean();
        Socket raw = new Socket();
        ScheduledFuture<?> stop = watchdog.schedule(() -> {
            expired.set(true);
            closeQuietly(raw);
        }, timeout.toNanos(), TimeUnit.NANOSECONDS);
        try (raw) {
            raw.connect(target, millisLeft(deadline));
            raw.setSoTimeout(millisLeft(deadline));
            Socket socket = isHttps(request.uri()) ? tls(raw, request.uri(), target.getPort()) : raw;
            OutputStream out = socket.getOutputStream();
            out.write(head);
            if (request.body() != null) {
                out.write(request.body());
            }
            out.flush();
            boolean bodyless = request.method().equals("HEAD");
            return new ResponseReader(socket, new BufferedInputStream(socket.getInputStream()), deadline)
                    .read(bodyless, maxBytes);
        } catch (IOException exception) {
            if (expired.get() || System.nanoTime() - deadline >= 0) {
                throw new SocketTimeoutException("Deadline reached");
            }
            throw exception;
        } finally {
            stop.cancel(false);
        }
    }

    @Override
    public void destroy() {
        watchdog.shutdownNow();
    }

    private static Socket tls(Socket raw, URI uri, int port) throws IOException {
        String host = stripBrackets(uri.getHost());
        SSLSocket tls = (SSLSocket) ((SSLSocketFactory) SSLSocketFactory.getDefault()).createSocket(raw, host, port, true);
        SSLParameters parameters = tls.getSSLParameters();
        parameters.setEndpointIdentificationAlgorithm("HTTPS");
        if (!isIpLiteral(host)) {
            parameters.setServerNames(List.of(new SNIHostName(host)));
        }
        tls.setSSLParameters(parameters);
        tls.startHandshake();
        return tls;
    }

    private static byte[] requestHead(Request request) {
        URI uri = request.uri();
        String target = uri.getRawPath() == null || uri.getRawPath().isEmpty() ? "/" : uri.getRawPath();
        if (uri.getRawQuery() != null) {
            target += "?" + uri.getRawQuery();
        }
        if (!TOKEN.matcher(request.method()).matches() || target.chars().anyMatch(c -> c <= ' ' || c >= 0x7F)) {
            throw new IllegalArgumentException("Invalid request line");
        }
        StringBuilder head = new StringBuilder(request.method()).append(' ').append(target).append(" HTTP/1.1\r\n")
                .append("Host: ").append(hostHeader(uri)).append("\r\n");
        boolean agent = false;
        for (Map.Entry<String, String> header : request.headers().entrySet()) {
            String name = header.getKey();
            String value = header.getValue();
            if (!TOKEN.matcher(name).matches() || RESTRICTED.contains(name.toLowerCase(Locale.ROOT))) {
                throw new IllegalArgumentException("Header not allowed: " + name);
            }
            if (value.chars().anyMatch(c -> (c < ' ' && c != '\t') || c == 0x7F)) {
                throw new IllegalArgumentException("Invalid value for the header " + name);
            }
            agent |= name.equalsIgnoreCase("user-agent");
            head.append(name).append(": ").append(value).append("\r\n");
        }
        if (!agent) {
            head.append("User-Agent: Kanop\r\n");
        }
        if (request.body() != null) {
            head.append("Content-Length: ").append(request.body().length).append("\r\n");
        } else if (Set.of("POST", "PUT", "PATCH").contains(request.method())) {
            head.append("Content-Length: 0\r\n");
        }
        head.append("Connection: close\r\n\r\n");
        return head.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static String hostHeader(URI uri) {
        int port = uri.getPort();
        boolean defaultPort = port == -1 || port == (isHttps(uri) ? 443 : 80);
        return defaultPort ? uri.getHost() : uri.getHost() + ":" + port;
    }

    private static boolean isHttps(URI uri) {
        return "https".equalsIgnoreCase(uri.getScheme());
    }

    private static int millisLeft(long deadline) throws SocketTimeoutException {
        long left = (deadline - System.nanoTime()) / 1_000_000;
        if (left <= 0) {
            throw new SocketTimeoutException("Deadline reached");
        }
        return (int) Math.min(Integer.MAX_VALUE, left);
    }

    private static boolean isIpLiteral(String host) {
        return host.contains(":") || host.chars().allMatch(c -> c == '.' || Character.isDigit(c));
    }

    private static String stripBrackets(String host) {
        return host.startsWith("[") && host.endsWith("]") ? host.substring(1, host.length() - 1) : host;
    }

    private static void closeQuietly(Socket socket) {
        try {
            socket.close();
        } catch (IOException exception) {
            // Closing only unblocks the reader; nothing else to do.
        }
    }

    private static final class ResponseReader {

        private final Socket socket;
        private final InputStream in;
        private final long deadline;
        private int headerBytes;

        ResponseReader(Socket socket, InputStream in, long deadline) {
            this.socket = socket;
            this.in = in;
            this.deadline = deadline;
        }

        Response read(boolean bodyless, int maxBytes) throws IOException, RemoteFetchException {
            int status = statusLine();
            while (status >= 100 && status < 200) {
                if (status == 101) {
                    throw new IOException("Unexpected protocol switch");
                }
                headers();
                status = statusLine();
            }
            Map<String, String> headers = headers();
            if (bodyless || status == 204 || status == 304) {
                return new Response(status, headers, new byte[0]);
            }
            String encoding = headers.getOrDefault("transfer-encoding", "").toLowerCase(Locale.ROOT);
            if (encoding.contains("chunked")) {
                return new Response(status, headers, chunked(maxBytes));
            }
            String length = headers.get("content-length");
            if (length != null) {
                return new Response(status, headers, fixed(length, maxBytes));
            }
            return new Response(status, headers, untilClose(maxBytes));
        }

        private int statusLine() throws IOException, RemoteFetchException {
            String[] parts = line().split(" ", 3);
            if (parts.length < 2 || !parts[0].startsWith("HTTP/1.")) {
                throw new IOException("Not an HTTP response");
            }
            try {
                return Integer.parseInt(parts[1]);
            } catch (NumberFormatException exception) {
                throw new IOException("Bad status");
            }
        }

        private Map<String, String> headers() throws IOException, RemoteFetchException {
            Map<String, String> headers = new LinkedHashMap<>();
            for (String line = line(); !line.isEmpty(); line = line()) {
                int colon = line.indexOf(':');
                if (colon <= 0 || line.charAt(0) == ' ' || line.charAt(0) == '\t') {
                    throw new IOException("Malformed header");
                }
                headers.putIfAbsent(line.substring(0, colon).trim().toLowerCase(Locale.ROOT),
                        line.substring(colon + 1).trim());
            }
            return headers;
        }

        private byte[] fixed(String length, int maxBytes) throws IOException, RemoteFetchException {
            long expected;
            try {
                expected = Long.parseLong(length);
            } catch (NumberFormatException exception) {
                throw new IOException("Bad length");
            }
            if (expected < 0) {
                throw new IOException("Bad length");
            }
            if (expected > maxBytes) {
                throw new RemoteFetchException(Reason.TOO_LARGE);
            }
            return exactly((int) expected);
        }

        private byte[] exactly(int length) throws IOException {
            byte[] body = new byte[length];
            int read = 0;
            while (read < body.length) {
                socket.setSoTimeout(millisLeft(deadline));
                int count = in.read(body, read, body.length - read);
                if (count < 0) {
                    throw new IOException("Truncated body");
                }
                read += count;
            }
            return body;
        }

        private byte[] chunked(int maxBytes) throws IOException, RemoteFetchException {
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            while (true) {
                String sizeLine = chunkLine();
                int extension = sizeLine.indexOf(';');
                long size;
                try {
                    size = Long.parseLong((extension < 0 ? sizeLine : sizeLine.substring(0, extension)).trim(), 16);
                } catch (NumberFormatException exception) {
                    throw new IOException("Bad chunk size");
                }
                if (size == 0) {
                    while (!line().isEmpty()) {
                        // Trailer fields are not used.
                    }
                    return body.toByteArray();
                }
                if (size < 0 || body.size() + size > maxBytes) {
                    throw new RemoteFetchException(Reason.TOO_LARGE);
                }
                body.write(exactly((int) size));
                if (!chunkLine().isEmpty()) {
                    throw new IOException("Bad chunk end");
                }
            }
        }

        private byte[] untilClose(int maxBytes) throws IOException, RemoteFetchException {
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            while (true) {
                socket.setSoTimeout(millisLeft(deadline));
                int read = in.read(buffer);
                if (read < 0) {
                    return body.toByteArray();
                }
                if (body.size() + read > maxBytes) {
                    throw new RemoteFetchException(Reason.TOO_LARGE);
                }
                body.write(buffer, 0, read);
            }
        }

        // Status, header and trailer lines share one budget, so a server cannot stream endless headers.
        private String line() throws IOException, RemoteFetchException {
            return line(true);
        }

        // Each chunk carries at least one byte of the bounded body, so only the line itself is bounded.
        private String chunkLine() throws IOException, RemoteFetchException {
            return line(false);
        }

        private String line(boolean header) throws IOException, RemoteFetchException {
            ByteArrayOutputStream line = new ByteArrayOutputStream();
            while (true) {
                socket.setSoTimeout(millisLeft(deadline));
                int next = in.read();
                if (next < 0) {
                    throw new IOException("Truncated response");
                }
                boolean tooLong = header ? ++headerBytes > MAX_HEADER_BYTES : line.size() >= MAX_CHUNK_LINE_BYTES;
                if (tooLong) {
                    throw new RemoteFetchException(Reason.TOO_LARGE);
                }
                if (next == '\n') {
                    String text = line.toString(StandardCharsets.ISO_8859_1);
                    return text.endsWith("\r") ? text.substring(0, text.length() - 1) : text;
                }
                line.write(next);
            }
        }
    }
}
