// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Id;
import jakarta.persistence.MappedSuperclass;

/**
 * The case and accent folded copies of an item's name and text (description, page body) that the database
 * computes (generated columns, V63): read by the search queries only, so the item entities do not load them.
 */
@MappedSuperclass
public abstract class SearchText {

    @Id
    private Long id;

    @Column(name = "name_folded", insertable = false, updatable = false)
    private String name;

    @Column(name = "description_folded", insertable = false, updatable = false)
    private String text;
}
