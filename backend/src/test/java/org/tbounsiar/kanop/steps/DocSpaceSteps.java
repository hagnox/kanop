// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.steps;

import io.cucumber.java.en.Given;
import lombok.RequiredArgsConstructor;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocPageVersion;
import org.tbounsiar.kanop.api.model.DocSpace;
import org.tbounsiar.kanop.api.model.DocSpaceMember;
import org.tbounsiar.kanop.api.model.DocSpaceRole;
import org.tbounsiar.kanop.api.repository.DocPageRepository;
import org.tbounsiar.kanop.api.repository.DocPageVersionRepository;
import org.tbounsiar.kanop.api.repository.DocSpaceMemberRepository;
import org.tbounsiar.kanop.api.repository.DocSpaceRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;

@RequiredArgsConstructor
public class DocSpaceSteps {

    private final DocSpaceRepository spaceRepository;
    private final DocSpaceMemberRepository memberRepository;
    private final DocPageRepository pageRepository;
    private final DocPageVersionRepository versionRepository;
    private final UserRepository userRepository;

    @Given("the documentation space {string} exists")
    public void spaceExists(String key) {
        DocSpace space = new DocSpace();
        space.setPkey(key);
        space.setName("Space " + key);
        spaceRepository.save(space);
    }

    @Given("{string} is {word} of documentation space {string}")
    public void member(String username, String role, String key) {
        DocSpaceMember member = new DocSpaceMember();
        member.setSpace(space(key));
        member.setUser(userRepository.findByUsername(username).orElseThrow());
        member.setRole(DocSpaceRole.valueOf(role));
        memberRepository.save(member);
    }

    @Given("the doc page {string} exists in documentation space {string}")
    public void pageExists(String title, String key) {
        DocSpace space = space(key);
        DocPage page = new DocPage();
        page.setSpace(space);
        page.setUid(pageRepository.findSpaceMaxUid(space.getId()).orElse(0) + 1);
        page.setRank(pageRepository.findSpaceRoots(space.getId()).size() + 1);
        page.setTitle(title);
        page.setBody("Body of " + title);
        page.setCurrentVersion(1);
        pageRepository.save(page);
        DocPageVersion version = new DocPageVersion();
        version.setPage(page);
        version.setNumber(1);
        version.setTitle(title);
        version.setBody(page.getBody());
        versionRepository.save(version);
    }

    private DocSpace space(String key) {
        return spaceRepository.findByPkey(key).orElseThrow();
    }
}
