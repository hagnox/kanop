// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

// Someone registered with the e-mail address of the account userId.
public record RegistrationAttemptedEvent(Long userId) {
}
