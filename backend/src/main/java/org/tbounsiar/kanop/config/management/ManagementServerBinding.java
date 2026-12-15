// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.management;

import java.net.InetAddress;
import java.net.UnknownHostException;
import org.springframework.boot.actuate.autoconfigure.web.ManagementContextConfiguration;
import org.springframework.boot.actuate.autoconfigure.web.ManagementContextType;
import org.springframework.boot.web.server.ConfigurableWebServerFactory;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.core.Ordered;
import org.springframework.core.env.Environment;

/**
 * Address of the management server: {@code KANOP_MANAGEMENT_ADDRESS}, loopback by default. Spring Boot refuses
 * {@code management.server.address} without a separate port, and the image sets the variable in every container,
 * so it is applied here, to the management server only (listed in the ManagementContextConfiguration imports).
 * Component scanning also creates it in the main context, where it does nothing.
 */
@ManagementContextConfiguration(value = ManagementContextType.CHILD, proxyBeanMethods = false)
public class ManagementServerBinding {

    public static final String ADDRESS = "KANOP_MANAGEMENT_ADDRESS";
    public static final String DEFAULT_ADDRESS = "127.0.0.1";

    @Bean
    WebServerFactoryCustomizer<ConfigurableWebServerFactory> managementServerAddress(ApplicationContext context,
                                                                                     Environment environment) {
        return new AddressCustomizer(context, environment.getProperty(ADDRESS, DEFAULT_ADDRESS));
    }

    // After Spring Boot's own management customizer (order 0), which sets management.server.address.
    private record AddressCustomizer(ApplicationContext context, String address)
            implements WebServerFactoryCustomizer<ConfigurableWebServerFactory>, Ordered {

        @Override
        public void customize(ConfigurableWebServerFactory factory) {
            if (!WebServerApplicationContext.hasServerNamespace(context, "management")) {
                return;
            }
            try {
                factory.setAddress(InetAddress.getByName(address));
            } catch (UnknownHostException exception) {
                throw new IllegalStateException(ADDRESS + " is not an address: " + address, exception);
            }
        }

        @Override
        public int getOrder() {
            return 1;
        }
    }
}
