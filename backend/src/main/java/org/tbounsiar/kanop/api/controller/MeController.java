// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import jakarta.validation.Valid;
import java.io.IOException;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.tbounsiar.kanop.api.dto.ChangePasswordRequest;
import org.tbounsiar.kanop.api.dto.MyProjectTasksDto;
import org.tbounsiar.kanop.api.dto.PreferencesDto;
import org.tbounsiar.kanop.api.dto.UnreadActivitiesDto;
import org.tbounsiar.kanop.api.dto.UpdatePreferencesRequest;
import org.tbounsiar.kanop.api.dto.UpdateProfileRequest;
import org.tbounsiar.kanop.api.dto.UserActivityDto;
import org.tbounsiar.kanop.api.dto.UserDto;
import org.tbounsiar.kanop.api.service.ActivityFeedService;
import org.tbounsiar.kanop.api.service.EmailChangeService;
import org.tbounsiar.kanop.api.service.MyTaskService;
import org.tbounsiar.kanop.api.service.UserPhotoService;
import org.tbounsiar.kanop.api.service.UserService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/me")
@RequiredArgsConstructor
public class MeController {

    private final UserService userService;
    private final ActivityFeedService activityFeedService;
    private final UserPhotoService photoService;
    private final EmailChangeService emailChangeService;
    private final MyTaskService myTaskService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public UserDto me() {
        return userService.me();
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/tasks")
    public List<MyProjectTasksDto> tasks() {
        return myTaskService.listMine();
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping
    public UserDto update(@Valid @RequestBody UpdateProfileRequest request) {
        return userService.updateMe(request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/email-change/resend")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void resendEmailChangeLink() {
        emailChangeService.resend();
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/email-change")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelEmailChange() {
        emailChangeService.cancel();
    }

    // The part's content type and file name are ignored: the type is read from the bytes.
    @AccessLevel(TokenLevel.WRITE)
    @PutMapping(path = "/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public UserDto uploadPhoto(@RequestPart("file") MultipartFile file) throws IOException {
        return photoService.upload(file.getBytes());
    }

    @AccessLevel(TokenLevel.WRITE)
    @DeleteMapping("/photo")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deletePhoto() {
        photoService.delete();
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/preferences")
    public PreferencesDto preferences() {
        return userService.preferences();
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/preferences")
    public PreferencesDto updatePreferences(@Valid @RequestBody UpdatePreferencesRequest request) {
        return userService.updatePreferences(request);
    }

    @AccessLevel(TokenLevel.WRITE)
    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        userService.changePassword(request);
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/activities")
    public List<UserActivityDto> activities() {
        return activityFeedService.recent();
    }

    @AccessLevel(TokenLevel.READ)
    @GetMapping("/activities/unread-count")
    public UnreadActivitiesDto unreadActivities() {
        return activityFeedService.unreadCount();
    }

    @AccessLevel(TokenLevel.WRITE)
    @PostMapping("/activities/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markActivitiesRead() {
        activityFeedService.markRead();
    }
}
