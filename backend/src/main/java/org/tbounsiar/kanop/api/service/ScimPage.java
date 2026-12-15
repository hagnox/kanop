// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

/**
 * SCIM paging (RFC 7644 section 3.4.2.4): a 1-based startIndex and a count, which need not fall on a page boundary.
 * Out-of-range values are clamped as the RFC asks, never refused.
 */
record ScimPage(long startIndex, int count, Sort sort) implements Pageable {

    static final int DEFAULT_COUNT = 100;
    static final int MAX_COUNT = 200;

    static ScimPage of(Integer startIndex, Integer count, Sort sort) {
        long start = startIndex == null || startIndex < 1 ? 1 : startIndex;
        int size = count == null ? DEFAULT_COUNT : Math.clamp(count, 0, MAX_COUNT);
        return new ScimPage(start, size, sort);
    }

    @Override
    public int getPageNumber() {
        return count == 0 ? 0 : (int) (getOffset() / count);
    }

    // A count of 0 asks for the total only; JPA still needs a positive limit.
    @Override
    public int getPageSize() {
        return Math.max(count, 1);
    }

    @Override
    public long getOffset() {
        return startIndex - 1;
    }

    @Override
    public Sort getSort() {
        return sort;
    }

    @Override
    public Pageable next() {
        return new ScimPage(startIndex + getPageSize(), count, sort);
    }

    @Override
    public Pageable previousOrFirst() {
        return hasPrevious() ? new ScimPage(Math.max(1, startIndex - getPageSize()), count, sort) : first();
    }

    @Override
    public Pageable first() {
        return new ScimPage(1, count, sort);
    }

    @Override
    public Pageable withPage(int pageNumber) {
        return new ScimPage(1L + (long) pageNumber * getPageSize(), count, sort);
    }

    @Override
    public boolean hasPrevious() {
        return startIndex > 1;
    }
}
