// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

/** Where a change of a programmatic access switch came from, as written in its audit event. */
public enum ProgrammaticAccessSource {
    UI,
    MCP,
    CONFIG
}
