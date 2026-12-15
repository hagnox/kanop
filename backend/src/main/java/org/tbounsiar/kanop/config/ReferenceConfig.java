// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.tbounsiar.kanop.api.controller.ReferencePathInterceptor;
import org.tbounsiar.kanop.api.service.ReferenceResolver;
import org.tbounsiar.kanop.config.security.TokenLimitsInterceptor;
import org.tbounsiar.kanop.mcp.TokenLimitedTools;
import org.tbounsiar.kanop.mcp.ToolReferences;
import org.tbounsiar.kanop.mcp.ToolSupport;

/**
 * References in place of ids: REST path variables and MCP tool parameters (see ReferenceResolver), then the limits
 * of personal access tokens on the resolved ids.
 */
@Configuration
@RequiredArgsConstructor
public class ReferenceConfig implements WebMvcConfigurer {

    private final ReferencePathInterceptor referencePathInterceptor;
    private final TokenLimitsInterceptor tokenLimitsInterceptor;

    // Static: a post-processor bean must not wait for its configuration class.
    @Bean
    static ToolReferences toolReferences(ObjectProvider<ReferenceResolver> resolver,
                                         ObjectProvider<ToolSupport> support) {
        return new ToolReferences(resolver, support);
    }

    @Bean
    static TokenLimitedTools tokenLimitedTools(ObjectProvider<ToolSupport> support) {
        return new TokenLimitedTools(support);
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(referencePathInterceptor).addPathPatterns("/api/**");
        registry.addInterceptor(tokenLimitsInterceptor);
    }
}
