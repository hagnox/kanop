// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

/** An event item whose REST form depends on who reads it (rights flags, own roles). Holds plain data only. */
@FunctionalInterface
public interface ViewerSpecific {

    Object forViewer(Viewer viewer);
}
