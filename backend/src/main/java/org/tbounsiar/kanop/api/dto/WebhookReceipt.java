// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

/** ACCEPTED (queued), DUPLICATE (delivery id already received) or IGNORED (event or repository not used). */
public record WebhookReceipt(String status) {

    public static final WebhookReceipt ACCEPTED = new WebhookReceipt("ACCEPTED");
    public static final WebhookReceipt DUPLICATE = new WebhookReceipt("DUPLICATE");
    public static final WebhookReceipt IGNORED = new WebhookReceipt("IGNORED");
}
