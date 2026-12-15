// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.event;

/**
 * Whether anybody listens to {@link EntityChangedEvent}s right now. While nobody does, changes are not turned
 * into events. {@link #missed()} reports committed changes that will never be delivered (not recorded while
 * nobody listened, dropped by a full queue, or not built): replay before now becomes impossible and the open
 * streams are told to refetch.
 */
public interface ChangeAudience {

    boolean listening();

    void missed();
}
