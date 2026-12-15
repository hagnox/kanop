// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.UserSummaryDto;
import org.tbounsiar.kanop.api.service.PersonalAccessTokenService;
import org.tbounsiar.kanop.api.service.UserPhotoService;
import org.tbounsiar.kanop.api.service.UserService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService userService;
    private final PersonalAccessTokenService tokenService;
    private final UserPhotoService photoService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public List<UserSummaryDto> search(@RequestParam(required = false) String query) {
        return userService.search(query);
    }

    // The current version is the one in the photoUrl of the user DTOs.
    @AccessLevel(TokenLevel.READ)
    @GetMapping("/{userId}/photo")
    public ResponseEntity<byte[]> photo(@PathVariable Long userId, @RequestParam(required = false) String v) {
        return ImageResponses.of(photoService.get(userId), v, ImageResponses.Visibility.PRIVATE,
                "default-src 'none'; sandbox");
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/{userId}/tokens")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeTokens(@PathVariable Long userId) {
        tokenService.revokeAllOf(userId);
    }
}
