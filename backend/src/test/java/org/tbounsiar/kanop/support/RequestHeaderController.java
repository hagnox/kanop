// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

// No production endpoint requires a header yet, so the error body of a missing one is checked here.
@RestController
public class RequestHeaderController {

    @GetMapping("/test-support/header")
    public void header(@RequestHeader("X-Kanop-Test") String value) {
    }
}
