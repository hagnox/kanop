// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.LinkForgeAccountRequest;
import org.tbounsiar.kanop.api.dto.MyForgeAccountDto;
import org.tbounsiar.kanop.api.service.ScmAccountService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/me/forge-accounts")
@RequiredArgsConstructor
public class ForgeAccountController {

    private final ScmAccountService accountService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<MyForgeAccountDto> mine() {
        return accountService.mine();
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/{connectionId}")
    public MyForgeAccountDto link(@PathVariable Long connectionId, @Valid @RequestBody LinkForgeAccountRequest request) {
        return accountService.link(connectionId, request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{connectionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unlink(@PathVariable Long connectionId) {
        accountService.unlink(connectionId);
    }
}
