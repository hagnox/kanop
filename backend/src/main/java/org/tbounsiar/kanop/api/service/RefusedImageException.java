// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

// An image RasterImages will not decode or SvgSanitizer will not rebuild; the message says why, for the error
// the caller reports.
class RefusedImageException extends RuntimeException {

    RefusedImageException(String message) {
        super(message);
    }

    static RefusedImageException damaged() {
        return new RefusedImageException("The image is damaged");
    }
}
