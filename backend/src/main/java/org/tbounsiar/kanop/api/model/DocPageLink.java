// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** An item cited by the current body of a page. targetId is not a foreign key: the item may be gone. */
@Entity
@Table(name = "doc_page_link")
@Getter
@Setter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class DocPageLink {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "page_id", nullable = false, updatable = false)
    private DocPage page;

    @Enumerated(EnumType.STRING)
    @Column(name = "target_type", nullable = false, updatable = false, length = 16)
    private DocReferenceType targetType;

    @Column(name = "target_id", nullable = false, updatable = false)
    private Long targetId;

    public DocPageLink(DocPage page, DocReferenceType targetType, Long targetId) {
        this.page = page;
        this.targetType = targetType;
        this.targetId = targetId;
    }
}
