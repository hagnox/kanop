// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.User;

public final class PhotoUrls {

    private PhotoUrls() {
    }

    public static String of(User user) {
        String hash = user.getPhotoHash();
        return hash == null ? null : "/api/v1/users/" + user.getId() + "/photo?v=" + ContentVersion.of(hash);
    }
}
