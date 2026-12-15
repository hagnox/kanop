// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.controller;

import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.dto.SearchItemType;
import org.tbounsiar.kanop.api.dto.SearchResultsDto;
import org.tbounsiar.kanop.api.service.SearchScope;
import org.tbounsiar.kanop.api.service.SearchService;
import org.tbounsiar.kanop.auth.token.AccessLevel;
import org.tbounsiar.kanop.auth.token.TokenLevel;

@RestController
@RequestMapping("/api/v1/search")
@RequiredArgsConstructor
public class SearchController {

    private final SearchService searchService;

    @AccessLevel(TokenLevel.READ)
    @GetMapping
    public SearchResultsDto search(@RequestParam(required = false) String q,
                                   @RequestParam(required = false) Integer limit,
                                   @RequestParam(required = false) Integer page,
                                   @RequestParam(required = false) Long projectId,
                                   @RequestParam(required = false) String projectKey,
                                   @RequestParam(name = "type", required = false) Set<SearchItemType> types) {
        return searchService.search(q, new SearchScope(limit, page, projectId, projectKey, types));
    }
}
