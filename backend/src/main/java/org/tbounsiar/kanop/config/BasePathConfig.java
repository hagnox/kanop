// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.boot.autoconfigure.web.WebProperties;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.boot.web.server.servlet.ConfigurableServletWebServerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.core.io.Resource;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.ResourceTransformer;
import org.springframework.web.servlet.resource.ResourceTransformerChain;
import org.springframework.web.servlet.resource.TransformedResource;
import org.springframework.web.util.HtmlUtils;

/**
 * Serves Kanop under its base path (KANOP_BASE_PATH): the servlet context path, and the {@code <base href>} of the
 * application shell, which every relative URL of the single-page application resolves against.
 */
@Configuration
public class BasePathConfig implements WebMvcConfigurer {

    public static final String INDEX = "/index.html";

    private final WebProperties webProperties;

    public BasePathConfig(WebProperties webProperties) {
        this.webProperties = webProperties;
    }

    // Taking the settings binds and validates them before the web server applies a context path, so a malformed
    // base path is reported as a setting, with its rule, instead of a failure to start Tomcat.
    @Bean
    ContextPathCustomizer basePathCustomizer(KanopProperties properties) {
        return new ContextPathCustomizer(properties.contextPath());
    }

    // After Boot's own customizer, which applies server.servlet.context-path.
    record ContextPathCustomizer(String contextPath)
            implements WebServerFactoryCustomizer<ConfigurableServletWebServerFactory>, Ordered {

        @Override
        public void customize(ConfigurableServletWebServerFactory factory) {
            factory.setContextPath(contextPath);
        }

        @Override
        public int getOrder() {
            return Ordered.LOWEST_PRECEDENCE;
        }
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler(INDEX)
                .addResourceLocations(webProperties.getResources().getStaticLocations())
                .resourceChain(false)
                .addTransformer(new BaseHrefTransformer());
    }

    /** Writes the context path into the shell's {@code <base href="/">}. */
    static final class BaseHrefTransformer implements ResourceTransformer {

        private static final Pattern BASE_HREF = Pattern.compile("(<base\\s+href=\")[^\"]*(\")");

        @Override
        public Resource transform(HttpServletRequest request, Resource resource, ResourceTransformerChain chain)
                throws IOException {
            Resource transformed = chain.transform(request, resource);
            String html = transformed.getContentAsString(StandardCharsets.UTF_8);
            // The servlet context's path is the configured one; the request's is the client's spelling of it, which
            // may be percent-encoded.
            String href = HtmlUtils.htmlEscape(request.getServletContext().getContextPath() + "/");
            String rewritten = BASE_HREF.matcher(html)
                    .replaceFirst("$1" + Matcher.quoteReplacement(href) + "$2");
            return new TransformedResource(transformed, rewritten.getBytes(StandardCharsets.UTF_8));
        }
    }
}
