// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@Controller
public class SpaForwardController {

    private static final String SEGMENT = "[^.]*";
    private static final String FIRST = "{a:(?!(?:api|oauth2|mcp|actuator|saml2|connect|userinfo|sse|scim)$)[^.]*}";
    private static final String SECOND = "{b:(?!oauth2$)[^.]*}";
    private static final String THIRD = "{c:" + SEGMENT + "}";
    private static final String FOURTH = "{d:" + SEGMENT + "}";
    private static final String FIFTH = "{e:" + SEGMENT + "}";
    private static final String SIXTH = "{f:" + SEGMENT + "}";

    @AccessLevel(TokenLevel.READ)
    @GetMapping({
            "/",
            "/" + FIRST,
            "/" + FIRST + "/" + SECOND,
            "/" + FIRST + "/" + SECOND + "/" + THIRD,
            "/" + FIRST + "/" + SECOND + "/" + THIRD + "/" + FOURTH,
            "/" + FIRST + "/" + SECOND + "/" + THIRD + "/" + FOURTH + "/" + FIFTH,
            "/" + FIRST + "/" + SECOND + "/" + THIRD + "/" + FOURTH + "/" + FIFTH + "/" + SIXTH
    })
    public String forward() {
        return "forward:/index.html";
    }
}
