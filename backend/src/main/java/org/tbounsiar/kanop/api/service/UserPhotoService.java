// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.dto.StoredImage;
import org.tbounsiar.kanop.api.dto.UserDto;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.PhotoSource;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.model.UserPhoto;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;

@Service
public class UserPhotoService {

    private final UserRepository userRepository;
    private final PhotoSanitizer sanitizer;
    private final PhotoStore store;
    private final TransactionTemplate transaction;

    public UserPhotoService(UserRepository userRepository, PhotoSanitizer sanitizer, PhotoStore store,
                            PlatformTransactionManager transactions) {
        this.userRepository = userRepository;
        this.sanitizer = sanitizer;
        this.store = store;
        this.transaction = new TransactionTemplate(transactions);
    }

    // Decoded before the transaction opens: waiting for a decode permit must not hold a database connection.
    @PreAuthorize("isAuthenticated()")
    public UserDto upload(byte[] bytes) {
        SanitizedImage photo = sanitizer.sanitize(bytes);
        return transaction.execute(status -> {
            User user = current();
            store.save(user, photo, PhotoSource.UPLOAD);
            return UserDto.of(user);
        });
    }

    @PreAuthorize("isAuthenticated()")
    @Transactional
    public void delete() {
        store.remove(current());
    }

    // The user, an administrator, or someone sharing a team or a project with the user (the people the user
    // search lists). Anyone else, an unknown user and a user without photo get the same answer, so neither
    // ids nor faces can be harvested here; the avatars then show the initials.
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public StoredImage get(Long userId) {
        User user = maySee(userId) ? userRepository.findById(userId).orElse(null) : null;
        UserPhoto photo = user == null || user.getPhotoHash() == null ? null : store.find(userId).orElse(null);
        if (photo == null) {
            throw new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.PHOTO_NOT_FOUND);
        }
        return new StoredImage(photo.getContent(), photo.getContentType(), user.getPhotoHash());
    }

    private boolean maySee(Long userId) {
        KanopPrincipal caller = CurrentUser.require();
        return caller.admin() || caller.id().equals(userId) || userRepository.sharesWork(userId, caller.id());
    }

    private User current() {
        return userRepository.findById(CurrentUser.id())
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.NOT_FOUND));
    }
}
