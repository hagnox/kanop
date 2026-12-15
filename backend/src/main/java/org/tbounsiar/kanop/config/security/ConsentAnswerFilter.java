// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.config.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpServletResponseWrapper;
import java.io.IOException;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;

/**
 * The consent page posts the user's answer with XMLHttpRequest and then opens the client's redirect URI itself. A
 * form post would be redirected to the client's loopback or https callback, and browsers check that redirect
 * against form-action, which the main content security policy limits to 'self'. So for a post to the authorization
 * endpoint that asks for JSON, the endpoint's redirect (code or error) is answered as 200 {"redirectUri": ...};
 * every other request is left as it is.
 */
final class ConsentAnswerFilter extends OncePerRequestFilter {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final RequestMatcher AUTHORIZATION_POST =
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.POST, "/oauth2/authorize");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (AUTHORIZATION_POST.matches(request) && asksForJson(request)) {
            chain.doFilter(request, new RedirectAsJson(response));
        } else {
            chain.doFilter(request, response);
        }
    }

    private static boolean asksForJson(HttpServletRequest request) {
        String accept = request.getHeader(HttpHeaders.ACCEPT);
        if (accept == null) {
            return false;
        }
        try {
            return MediaType.parseMediaTypes(accept).stream()
                    .anyMatch(type -> type.equalsTypeAndSubtype(MediaType.APPLICATION_JSON));
        } catch (InvalidMediaTypeException exception) {
            return false;
        }
    }

    private static final class RedirectAsJson extends HttpServletResponseWrapper {

        RedirectAsJson(HttpServletResponse response) {
            super(response);
        }

        @Override
        public void sendRedirect(String location) throws IOException {
            answer(location);
        }

        @Override
        public void sendRedirect(String location, int status) throws IOException {
            answer(location);
        }

        @Override
        public void sendRedirect(String location, boolean clearBuffer) throws IOException {
            answer(location);
        }

        @Override
        public void sendRedirect(String location, int status, boolean clearBuffer) throws IOException {
            answer(location);
        }

        private void answer(String location) throws IOException {
            resetBuffer();
            setStatus(HttpServletResponse.SC_OK);
            setContentType(MediaType.APPLICATION_JSON_VALUE);
            setCharacterEncoding("UTF-8");
            getWriter().write(JSON.writeValueAsString(Map.of("redirectUri", location)));
            flushBuffer();
        }
    }
}
