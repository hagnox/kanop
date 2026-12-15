// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

public record NotificationMail(Long userId, String to, String subject, String text) {
}
