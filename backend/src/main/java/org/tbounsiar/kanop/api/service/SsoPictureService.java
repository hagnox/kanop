// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.RetryLaterException;
import org.tbounsiar.kanop.api.model.PhotoSource;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.model.UserIdentity;
import org.tbounsiar.kanop.api.repository.UserIdentityRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.common.net.PublicHttpsClient;
import org.tbounsiar.kanop.common.net.RemoteFetchException;

// Takes the identity provider's picture as the user's photo. Called in the background after an SSO
// login, for the user the login resolved to, outside any request: no method security.
@Service
public class SsoPictureService {

    private enum Decision {
        NOTHING, RECORD_ONLY, FETCH
    }

    private final UserRepository userRepository;
    private final UserIdentityRepository identityRepository;
    private final PhotoSanitizer sanitizer;
    private final PhotoStore store;
    private final PublicHttpsClient http;
    private final TransactionTemplate transaction;

    public SsoPictureService(UserRepository userRepository, UserIdentityRepository identityRepository,
                             PhotoSanitizer sanitizer, PhotoStore store, PublicHttpsClient http,
                             PlatformTransactionManager transactions) {
        this.userRepository = userRepository;
        this.identityRepository = identityRepository;
        this.sanitizer = sanitizer;
        this.store = store;
        this.http = http;
        this.transaction = new TransactionTemplate(transactions);
        this.transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    // The claim is recorded once it is settled: picture stored, or refused for good (bad URL, private
    // address, 4xx, not an accepted image). A timeout, a network error, a 5xx or busy decoders leave it
    // unrecorded so the next login tries again. The download happens outside any transaction.
    public void apply(Long userId, String issuer, String subject, String pictureUrl) throws RemoteFetchException {
        if (pictureUrl == null || pictureUrl.isBlank() || pictureUrl.length() > PublicHttpsClient.MAX_URL_LENGTH) {
            return;
        }
        Decision decision = transaction.execute(status -> decide(userId, issuer, subject, pictureUrl));
        if (decision == Decision.NOTHING) {
            return;
        }
        if (decision == Decision.RECORD_ONLY) {
            record(userId, issuer, subject, pictureUrl, null);
            return;
        }
        SanitizedImage photo;
        try {
            photo = sanitizer.sanitize(http.get(pictureUrl, PhotoSanitizer.MAX_BYTES));
        } catch (RemoteFetchException exception) {
            if (!exception.getReason().isTransient()) {
                record(userId, issuer, subject, pictureUrl, null);
            }
            throw exception;
        } catch (RetryLaterException exception) {
            throw exception;
        } catch (ApiRuntimeException exception) {
            record(userId, issuer, subject, pictureUrl, null);
            throw exception;
        }
        record(userId, issuer, subject, pictureUrl, photo);
    }

    private Decision decide(Long userId, String issuer, String subject, String pictureUrl) {
        UserIdentity identity = identity(userId, issuer, subject);
        if (identity == null || pictureUrl.equals(identity.getPictureUrl())) {
            return Decision.NOTHING;
        }
        return uploaded(userId) ? Decision.RECORD_ONLY : Decision.FETCH;
    }

    private void record(Long userId, String issuer, String subject, String pictureUrl, SanitizedImage photo) {
        transaction.executeWithoutResult(status -> {
            UserIdentity identity = identity(userId, issuer, subject);
            if (identity == null) {
                return;
            }
            identity.setPictureUrl(pictureUrl);
            User user = userRepository.findById(userId).orElse(null);
            if (photo != null && user != null && !uploaded(userId)) {
                store.save(user, photo, PhotoSource.SSO);
            }
        });
    }

    private UserIdentity identity(Long userId, String issuer, String subject) {
        return identityRepository.findByIssuerAndSubject(issuer, subject)
                .filter(found -> found.getUser().getId().equals(userId))
                .orElse(null);
    }

    // An uploaded photo always wins over the identity provider's picture.
    private boolean uploaded(Long userId) {
        return store.find(userId).map(photo -> photo.getSource() == PhotoSource.UPLOAD).orElse(false);
    }
}
