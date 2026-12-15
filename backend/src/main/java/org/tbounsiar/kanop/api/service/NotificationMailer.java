// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import jakarta.mail.MessagingException;
import java.time.Duration;
import java.util.List;
import java.util.function.Consumer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.common.BackgroundQueue;

// Mails leave on a private single-thread executor after commit, so a slow or failing SMTP server never
// delays or breaks the request. No retry: a lost notification is acceptable.
@Slf4j
@Component
@RequiredArgsConstructor
public class NotificationMailer implements DisposableBean {

    private static final int QUEUE_CAPACITY = 1000;
    private static final Duration SHUTDOWN_GRACE = Duration.ofSeconds(10);

    private final NotificationComposer composer;
    private final ObjectProvider<JavaMailSender> mailSender;
    private final BrandedMail branding;
    private final BackgroundQueue queue = new BackgroundQueue("kanop-notifications", QUEUE_CAPACITY);

    public void dispatch(List<StoryNotice> notices) {
        if (!notices.isEmpty()) {
            enqueue(notices.size() + " story notifications", sender -> composeAndDeliver(sender, notices));
        }
    }

    /** A mail already composed by the caller, e.g. an account notice. */
    public void send(NotificationMail mail) {
        enqueue("account notice to user id " + mail.userId(), sender -> deliver(sender, List.of(mail)));
    }

    public boolean awaitIdle(Duration timeout) {
        return queue.awaitIdle(timeout);
    }

    @Override
    public void destroy() {
        queue.shutdown(SHUTDOWN_GRACE);
    }

    private void enqueue(String what, Consumer<JavaMailSender> job) {
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null) {
            log.debug("Mail is not configured: {} dropped", what);
            return;
        }
        if (!queue.submit(() -> job.accept(sender))) {
            log.warn("Notification queue full: {} dropped", what);
        }
    }

    private void composeAndDeliver(JavaMailSender sender, List<StoryNotice> notices) {
        List<NotificationMail> mails;
        try {
            mails = composer.compose(notices);
        } catch (RuntimeException exception) {
            log.error("Story notifications could not be prepared: {}", exception.getClass().getName());
            return;
        }
        deliver(sender, mails);
    }

    private void deliver(JavaMailSender sender, List<NotificationMail> mails) {
        BrandedMail.Brand brand;
        try {
            brand = branding.current();
        } catch (RuntimeException exception) {
            log.error("Branding of {} notification emails could not be read: {}", mails.size(),
                    exception.getClass().getName());
            return;
        }
        for (NotificationMail mail : mails) {
            try {
                sender.send(brand.message(sender, mail.to(), mail.subject(), mail.text()));
            } catch (MessagingException | RuntimeException exception) {
                log.error("Notification email for user id {} was not sent: {}", mail.userId(),
                        exception.getClass().getName());
            }
        }
        log.debug("{} notification emails sent", mails.size());
    }
}
