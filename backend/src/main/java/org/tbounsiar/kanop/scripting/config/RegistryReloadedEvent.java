// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

// Published after each load of the config folder, once the new snapshot is current.
public record RegistryReloadedEvent(RegistrySnapshot snapshot) {
}
