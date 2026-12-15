// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

// Names of the entitlement mappings currently loaded. A membership row whose source names no loaded
// mapping is an orphan and is treated as a manual row. No bean when scripting is disabled.
public interface ActiveMappings {

    boolean isActive(String name);
}
