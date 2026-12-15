// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.auth.external;

import java.time.Duration;
import java.util.Collection;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.tbounsiar.kanop.api.dto.SsoProviderDto;
import org.tbounsiar.kanop.api.service.SsoPictureService;
import org.tbounsiar.kanop.common.BackgroundQueue;
import org.tbounsiar.kanop.common.net.RemoteFetchException;
import org.tbounsiar.kanop.config.KanopProperties;

// Gives a user signing in through SSO the identity provider's picture (OIDC claim, or the configured SAML
// attribute). The download runs on a background queue: the login never waits for DNS or the picture host.
@Slf4j
@Component
@RequiredArgsConstructor
public class SsoPictureListener implements DisposableBean {

    private static final int QUEUE_CAPACITY = 200;
    private static final Duration SHUTDOWN_GRACE = Duration.ofSeconds(10);

    private final SsoPictureService pictures;
    private final SsoProviders providers;
    private final KanopProperties properties;
    private final BackgroundQueue queue = new BackgroundQueue("kanop-sso-pictures", QUEUE_CAPACITY);

    // After the login transaction commits (immediately when there is none). Never throws.
    @TransactionalEventListener(fallbackExecution = true)
    public void onLogin(SsoLoginEvent event) {
        String url = pictureUrl(event);
        if (url != null && !queue.submit(() -> apply(event, url))) {
            log.warn("SSO picture queue full: picture of user {} skipped", event.userId());
        }
    }

    public boolean awaitIdle(Duration timeout) {
        return queue.awaitIdle(timeout);
    }

    @Override
    public void destroy() {
        queue.shutdown(SHUTDOWN_GRACE);
    }

    private void apply(SsoLoginEvent event, String url) {
        try {
            pictures.apply(event.userId(), event.issuer(), event.subject(), url);
        } catch (RemoteFetchException exception) {
            log.warn("SSO picture of user {} not fetched: {}", event.userId(), exception.getReason());
        } catch (RuntimeException exception) {
            log.warn("SSO picture of user {} not stored: {}", event.userId(), exception.getClass().getSimpleName());
        }
    }

    private String pictureUrl(SsoLoginEvent event) {
        KanopProperties.Sso sso = properties.auth().sso();
        boolean saml = providers.saml2().stream().map(SsoProviderDto::id).anyMatch(event.registrationId()::equals);
        String name = saml ? sso.samlPictureAttribute() : sso.oidcPictureClaim();
        if (name == null || name.isBlank() || event.attributes() == null) {
            return null;
        }
        Object value = event.attributes().get(name);
        if (value instanceof Collection<?> values) {
            value = values.isEmpty() ? null : values.iterator().next();
        }
        return value == null ? null : value.toString();
    }
}
