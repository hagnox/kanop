// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.time.Clock;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.tbounsiar.kanop.api.model.PhotoSource;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.model.UserPhoto;
import org.tbounsiar.kanop.api.repository.UserPhotoRepository;
import org.tbounsiar.kanop.common.Hashes;

// Keeps user_photo and app_user.photo_hash in step. Package-private: callers enforce their own rules.
@Component
@RequiredArgsConstructor
class PhotoStore {

    private final UserPhotoRepository photos;
    private final Clock clock;

    Optional<UserPhoto> find(Long userId) {
        return photos.findById(userId);
    }

    void save(User user, SanitizedImage photo, PhotoSource source) {
        UserPhoto row = photos.findById(user.getId()).orElseGet(() -> {
            UserPhoto created = new UserPhoto();
            created.setUserId(user.getId());
            return created;
        });
        row.setContent(photo.content());
        row.setContentType(photo.mediaType());
        row.setSource(source);
        row.setUpdatedAt(clock.instant());
        photos.save(row);
        user.setPhotoHash(Hashes.sha256Hex(photo.content()));
    }

    void remove(User user) {
        photos.findById(user.getId()).ifPresent(photos::delete);
        user.setPhotoHash(null);
    }
}
