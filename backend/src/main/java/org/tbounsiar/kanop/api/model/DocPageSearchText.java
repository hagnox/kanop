// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.AttributeOverride;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "doc_page")
@AttributeOverride(name = "name", column = @Column(name = "title_folded", insertable = false, updatable = false))
@AttributeOverride(name = "text", column = @Column(name = "body_folded", columnDefinition = "text",
        insertable = false, updatable = false))
public class DocPageSearchText extends SearchText {
}
