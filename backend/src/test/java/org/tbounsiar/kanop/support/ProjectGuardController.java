// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.support;

import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.tbounsiar.kanop.api.repository.ProjectRepository;

@RestController
@RequestMapping("/test-support/projects/{key}")
@RequiredArgsConstructor
public class ProjectGuardController {

    private final ProjectRepository projectRepository;
    private final ProjectGuardService guard;

    @GetMapping("/read")
    public void read(@PathVariable String key) {
        guard.read(id(key));
    }

    @GetMapping("/member")
    public void member(@PathVariable String key) {
        guard.member(id(key));
    }

    @GetMapping("/team")
    public void team(@PathVariable String key) {
        guard.team(id(key));
    }

    @GetMapping("/po")
    public void po(@PathVariable String key) {
        guard.po(id(key));
    }

    @GetMapping("/sm")
    public void sm(@PathVariable String key) {
        guard.sm(id(key));
    }

    @GetMapping("/po-sm")
    public void poSm(@PathVariable String key) {
        guard.poSm(id(key));
    }

    @GetMapping("/po-writable")
    public void poWritable(@PathVariable String key) {
        guard.poWritable(id(key));
    }

    @GetMapping("/project")
    public void project(@PathVariable String key) {
        guard.project(id(key));
    }

    private Long id(String key) {
        return projectRepository.findByPkey(key).orElseThrow().getId();
    }
}
