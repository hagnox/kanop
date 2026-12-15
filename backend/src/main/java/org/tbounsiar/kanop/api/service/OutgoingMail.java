// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

/** Whether this server can send mail: Spring Boot creates the mail sender only when spring.mail.host is set. */
@Component
@RequiredArgsConstructor
public class OutgoingMail {

    private final ObjectProvider<JavaMailSender> sender;

    public boolean configured() {
        return sender.getIfAvailable() != null;
    }
}
