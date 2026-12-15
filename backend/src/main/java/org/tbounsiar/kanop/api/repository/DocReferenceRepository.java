// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import jakarta.persistence.EntityManager;
import java.util.Collection;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocReferenceType;
import org.tbounsiar.kanop.api.model.DocSpace;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.Project;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.Task;

/** The items that page references name: projects by key, then items by project and uid. */
@Repository
@RequiredArgsConstructor
public class DocReferenceRepository {

    private final EntityManager entityManager;

    public List<Project> projects(Collection<String> keys) {
        return entityManager.createQuery("select p from Project p where p.pkey in :keys", Project.class)
                .setParameter("keys", keys).getResultList();
    }

    public List<DocSpace> spaces(Collection<String> keys) {
        return entityManager.createQuery("select s from DocSpace s where s.pkey in :keys", DocSpace.class)
                .setParameter("keys", keys).getResultList();
    }

    public List<DocPage> spacePages(Long spaceId, Collection<Integer> uids) {
        return entityManager.createQuery("select p from DocPage p where p.space.id = :spaceId and p.uid in :uids",
                        DocPage.class)
                .setParameter("spaceId", spaceId).setParameter("uids", uids).getResultList();
    }

    public List<Story> stories(Long projectId, Collection<Integer> uids) {
        return items(Story.class, "", projectId, uids);
    }

    public List<Task> tasks(Long projectId, Collection<Integer> uids) {
        return items(Task.class, " left join fetch i.story left join fetch i.sprint", projectId, uids);
    }

    public List<Feature> features(Long projectId, Collection<Integer> uids) {
        return items(Feature.class, "", projectId, uids);
    }

    public List<DocPage> pages(Long projectId, Collection<Integer> uids) {
        return items(DocPage.class, "", projectId, uids);
    }

    public boolean exists(DocReferenceType type, Long projectId, Long id) {
        return !entityManager.createQuery("select i.id from " + entity(type) + " i where i.id = :id"
                        + " and i.project.id = :projectId", Long.class)
                .setParameter("id", id).setParameter("projectId", projectId).setMaxResults(1)
                .getResultList().isEmpty();
    }

    private <T> List<T> items(Class<T> type, String fetch, Long projectId, Collection<Integer> uids) {
        return entityManager.createQuery("select i from " + type.getSimpleName() + " i" + fetch
                        + " where i.project.id = :projectId and i.uid in :uids", type)
                .setParameter("projectId", projectId).setParameter("uids", uids).getResultList();
    }

    private static String entity(DocReferenceType type) {
        return switch (type) {
            case STORY -> Story.class.getSimpleName();
            case TASK -> Task.class.getSimpleName();
            case FEATURE -> Feature.class.getSimpleName();
            case DOC_PAGE -> DocPage.class.getSimpleName();
        };
    }
}
