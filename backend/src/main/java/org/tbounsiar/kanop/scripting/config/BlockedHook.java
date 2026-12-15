// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.scripting.config;

// A validation (sync) hook whose file did not load: the changes it would have checked are refused until
// the file is fixed or removed. file: the hook file, reason: why it did not load.
public record BlockedHook(String name, String file, String on, HookFilter filter, String reason) {
}
