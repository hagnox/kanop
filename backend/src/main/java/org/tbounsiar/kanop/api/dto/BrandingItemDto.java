// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

// Where one branding item comes from. file: the file it was read from or refused in, null when the folder does
// not set it. error: why the file was refused (a message written by Kanop, never the content), the item then
// keeps the Kanop default.
public record BrandingItemDto(Source source, String file, String error) {

    public static final BrandingItemDto UNSET = new BrandingItemDto(Source.DEFAULT, null, null);

    public enum Source {
        FILE, DEFAULT
    }

    public static BrandingItemDto read(String file) {
        return new BrandingItemDto(Source.FILE, file, null);
    }

    public static BrandingItemDto refused(String file, String error) {
        return new BrandingItemDto(Source.DEFAULT, file, error);
    }
}
