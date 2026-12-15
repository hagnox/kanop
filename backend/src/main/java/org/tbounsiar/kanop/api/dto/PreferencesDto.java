// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.dto;

import org.tbounsiar.kanop.api.model.User;

public record PreferencesDto(boolean emailNotifications, String language) {

    public static PreferencesDto of(User user) {
        return new PreferencesDto(user.isEmailNotifications(), user.getLanguage());
    }
}
