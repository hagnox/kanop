// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import jakarta.mail.Address;
import jakarta.mail.Message;
import jakarta.mail.MessagingException;
import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimePart;
import java.io.IOException;
import java.time.Duration;
import java.util.Arrays;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.service.NotificationMailer;

// Mails are captured as simple messages (sender, recipients, subject, plain text) for the assertions; the MIME
// message itself is kept for the inline parts.
@Component
public class CapturingMailSender extends JavaMailSenderImpl {

    // A held server accepts no message until released, or until this wait ends.
    private static final long HOLD_SECONDS = 3;

    private volatile CountDownLatch held;
    private final List<SimpleMailMessage> sent = new CopyOnWriteArrayList<>();
    private final Map<SimpleMailMessage, MimeMessage> mime = Collections.synchronizedMap(new IdentityHashMap<>());
    private final ObjectProvider<NotificationMailer> notifications;

    public CapturingMailSender(ObjectProvider<NotificationMailer> notifications) {
        this.notifications = notifications;
    }

    @Override
    public void send(SimpleMailMessage... messages) {
        awaitRelease();
        sent.addAll(List.of(messages));
    }

    @Override
    public void send(MimeMessage... messages) {
        awaitRelease();
        for (MimeMessage message : messages) {
            SimpleMailMessage simple = simple(message);
            mime.put(simple, message);
            sent.add(simple);
        }
    }

    public void hold() {
        held = new CountDownLatch(1);
    }

    public void release() {
        CountDownLatch latch = held;
        held = null;
        if (latch != null) {
            latch.countDown();
        }
    }

    private void awaitRelease() {
        CountDownLatch latch = held;
        if (latch == null) {
            return;
        }
        try {
            latch.await(HOLD_SECONDS, TimeUnit.SECONDS);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
        }
    }

    // Notification mails leave asynchronously after commit.
    public void awaitDelivery() {
        if (!notifications.getObject().awaitIdle(Duration.ofSeconds(10))) {
            throw new IllegalStateException("Notification mails still pending");
        }
    }

    public List<SimpleMailMessage> sent() {
        return sent;
    }

    // null for a mail sent as a simple message.
    public MimeMessage mimeOf(SimpleMailMessage message) {
        return mime.get(message);
    }

    /** The token of the first link to the given page of the application in the mail, such as "/reset-password". */
    public static String linkToken(SimpleMailMessage message, String page) {
        Matcher matcher = Pattern.compile(Pattern.quote(page) + "\\?token=([A-Za-z0-9_-]+)").matcher(message.getText());
        if (!matcher.find()) {
            throw new AssertionError("no link to " + page + " in " + message.getText());
        }
        return matcher.group(1);
    }

    public void clear() {
        sent.clear();
        mime.clear();
    }

    private static SimpleMailMessage simple(MimeMessage message) {
        try {
            SimpleMailMessage simple = new SimpleMailMessage();
            simple.setFrom(((InternetAddress) message.getFrom()[0]).toUnicodeString());
            simple.setTo(Arrays.stream(message.getRecipients(Message.RecipientType.TO)).map(Address::toString)
                    .toArray(String[]::new));
            simple.setSubject(message.getSubject());
            simple.setText(plainText(message));
            return simple;
        } catch (MessagingException | IOException exception) {
            throw new IllegalStateException(exception);
        }
    }

    private static String plainText(Part part) throws MessagingException, IOException {
        Object content = part.getContent();
        if (content instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                String text = plainText(multipart.getBodyPart(i));
                if (text != null) {
                    return text;
                }
            }
            return null;
        }
        return isPlainText(part) && content instanceof String text ? text : null;
    }

    // The type given to the content: the Content-Type headers are only written when the message is sent.
    private static boolean isPlainText(Part part) throws MessagingException {
        return part.getDataHandler().getContentType().toLowerCase(Locale.ROOT).startsWith("text/plain");
    }

    // null without an HTML part.
    public static String htmlText(Part part) throws MessagingException, IOException {
        Object content = part.getContent();
        if (content instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                String html = htmlText(multipart.getBodyPart(i));
                if (html != null) {
                    return html;
                }
            }
            return null;
        }
        boolean html = part.getDataHandler().getContentType().toLowerCase(Locale.ROOT).startsWith("text/html");
        return html && content instanceof String text ? text : null;
    }

    public static MimePart inlinePart(Part part, String contentId) throws MessagingException, IOException {
        if (part instanceof MimePart mimePart && ("<" + contentId + ">").equals(mimePart.getContentID())) {
            return mimePart;
        }
        if (part.getContent() instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                MimePart found = inlinePart(multipart.getBodyPart(i), contentId);
                if (found != null) {
                    return found;
                }
            }
        }
        return null;
    }
}
