// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.tbounsiar.kanop.api.dto.CreateDocSpaceRequest;
import org.tbounsiar.kanop.api.dto.DocSpaceDto;
import org.tbounsiar.kanop.api.dto.DocSpaceMemberDto;
import org.tbounsiar.kanop.api.dto.SetDocSpaceMemberRequest;
import org.tbounsiar.kanop.api.dto.UpdateDocSpaceRequest;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException;
import org.tbounsiar.kanop.api.exception.ApiRuntimeException.Code;
import org.tbounsiar.kanop.api.model.DocSpace;
import org.tbounsiar.kanop.api.model.DocSpaceMember;
import org.tbounsiar.kanop.api.model.DocSpaceRole;
import org.tbounsiar.kanop.api.model.User;
import org.tbounsiar.kanop.api.repository.DocSpaceMemberRepository;
import org.tbounsiar.kanop.api.repository.DocSpaceRepository;
import org.tbounsiar.kanop.api.repository.ProjectRepository;
import org.tbounsiar.kanop.api.repository.UserRepository;
import org.tbounsiar.kanop.auth.CurrentUser;
import org.tbounsiar.kanop.auth.KanopPrincipal;
import org.tbounsiar.kanop.auth.token.TokenLimits;
import org.tbounsiar.kanop.config.security.DocSpaceSecurity;

/**
 * Documentation spaces and their members. Administrators create spaces (the creator becomes their manager);
 * managers rename and delete them and choose their members. A space always keeps one manager.
 */
@Service
@RequiredArgsConstructor
public class DocSpaceService {

    private final DocSpaceRepository spaceRepository;
    private final DocSpaceMemberRepository memberRepository;
    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final DocSpaceSecurity security;
    private final DocPages pages;

    public static ApiRuntimeException notFound() {
        return new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.DOC_SPACE_NOT_FOUND);
    }

    /** The caller's spaces; every space for an administrator; none for a token limited to some projects. */
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public List<DocSpaceDto> list() {
        KanopPrincipal principal = CurrentUser.require();
        if (TokenLimits.current().projectLimited()) {
            return List.of();
        }
        List<DocSpaceMember> memberships = memberRepository.findWithSpaceByUserId(principal.id());
        if (!principal.admin()) {
            return memberships.stream().map(member -> DocSpaceDto.of(member.getSpace(), member.getRole())).toList();
        }
        Map<Long, DocSpaceRole> roles = memberships.stream()
                .collect(Collectors.toMap(member -> member.getSpace().getId(), DocSpaceMember::getRole));
        return spaceRepository.findAllByKey().stream()
                .map(space -> DocSpaceDto.of(space, roles.get(space.getId()))).toList();
    }

    @PreAuthorize("@docSpaceSecurity.canCreate()")
    @Transactional
    public DocSpaceDto create(CreateDocSpaceRequest request) {
        // Page references (<KEY>-D<uid>) need project and documentation space keys to be distinct.
        if (spaceRepository.existsByPkey(request.key()) || projectRepository.existsByPkey(request.key())) {
            throw keyTaken();
        }
        User creator = userRepository.getReferenceById(CurrentUser.id());
        DocSpace space = new DocSpace();
        space.setPkey(request.key());
        space.setName(request.name().trim());
        space.setCreatedBy(creator);
        try {
            spaceRepository.saveAndFlush(space);
        } catch (DataIntegrityViolationException exception) {
            throw keyTaken();
        }
        DocSpaceMember manager = new DocSpaceMember();
        manager.setSpace(space);
        manager.setUser(creator);
        manager.setRole(DocSpaceRole.MANAGER);
        memberRepository.save(manager);
        return DocSpaceDto.of(space, DocSpaceRole.MANAGER);
    }

    @PreAuthorize("@docSpaceSecurity.visible(#spaceId)")
    @Transactional(readOnly = true)
    public DocSpaceDto get(Long spaceId) {
        return DocSpaceDto.of(find(spaceId), security.role(spaceId));
    }

    @PreAuthorize("@docSpaceSecurity.visible(#spaceId) and @docSpaceSecurity.manageable(#spaceId)")
    @Transactional
    public DocSpaceDto update(Long spaceId, UpdateDocSpaceRequest request) {
        DocSpace space = pages.lockSpace(spaceId);
        space.setName(request.name().trim());
        spaceRepository.flush();
        return DocSpaceDto.of(space, security.role(spaceId));
    }

    /** Deletes the space with its pages, their versions, comments and attachments. */
    @PreAuthorize("@docSpaceSecurity.visible(#spaceId) and @docSpaceSecurity.manageable(#spaceId)")
    @Transactional
    public void delete(Long spaceId) {
        DocSpace space = pages.lockSpace(spaceId);
        // Removed one by one so that each member's event stream learns that the space is gone; the database
        // deletes the pages with the space.
        memberRepository.deleteAll(memberRepository.findBySpaceId(spaceId));
        memberRepository.flush();
        spaceRepository.delete(space);
    }

    @PreAuthorize("@docSpaceSecurity.visible(#spaceId)")
    @Transactional(readOnly = true)
    public List<DocSpaceMemberDto> members(Long spaceId) {
        return memberRepository.findWithUserBySpaceId(spaceId).stream().map(DocSpaceMemberDto::of).toList();
    }

    /** Adds the user to the space or changes their role. */
    @PreAuthorize("@docSpaceSecurity.visible(#spaceId) and @docSpaceSecurity.manageable(#spaceId)")
    @Transactional
    public DocSpaceMemberDto setMember(Long spaceId, Long userId, SetDocSpaceMemberRequest request) {
        DocSpace space = pages.lockSpace(spaceId);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiRuntimeException(HttpStatus.NOT_FOUND, Code.USER_NOT_FOUND));
        DocSpaceMember member = memberRepository.findBySpaceIdAndUserId(spaceId, userId).orElse(null);
        if (member == null) {
            member = new DocSpaceMember();
            member.setSpace(space);
            member.setUser(user);
        } else if (member.getRole() == DocSpaceRole.MANAGER && request.role() != DocSpaceRole.MANAGER) {
            requireAnotherManager(spaceId);
        }
        member.setRole(request.role());
        return DocSpaceMemberDto.of(memberRepository.saveAndFlush(member));
    }

    @PreAuthorize("@docSpaceSecurity.visible(#spaceId) and @docSpaceSecurity.manageable(#spaceId)")
    @Transactional
    public void removeMember(Long spaceId, Long userId) {
        pages.lockSpace(spaceId);
        memberRepository.findBySpaceIdAndUserId(spaceId, userId).ifPresent(member -> {
            if (member.getRole() == DocSpaceRole.MANAGER) {
                requireAnotherManager(spaceId);
            }
            memberRepository.delete(member);
        });
    }

    private DocSpace find(Long spaceId) {
        return spaceRepository.findById(spaceId).orElseThrow(DocSpaceService::notFound);
    }

    // Called under the space lock, so two managers cannot remove each other at once.
    private void requireAnotherManager(Long spaceId) {
        if (memberRepository.countBySpaceIdAndRole(spaceId, DocSpaceRole.MANAGER) <= 1) {
            throw new ApiRuntimeException(HttpStatus.CONFLICT, Code.DOC_SPACE_LAST_MANAGER,
                    "A documentation space keeps at least one manager");
        }
    }

    private static ApiRuntimeException keyTaken() {
        return new ApiRuntimeException(HttpStatus.CONFLICT, Code.DOC_SPACE_KEY_TAKEN,
                "This key is already used by a project or a documentation space");
    }
}
