// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import jakarta.persistence.EntityManager;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;
import org.tbounsiar.kanop.api.model.AcceptanceTest;
import org.tbounsiar.kanop.api.model.Actor;
import org.tbounsiar.kanop.api.model.Comment;
import org.tbounsiar.kanop.api.model.DocAttachment;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.ItemAttachment;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.Tag;
import org.tbounsiar.kanop.api.model.Task;

/**
 * Project-wide reads of a project export: one query per kind of item, and the many-to-many links (tags,
 * followers) as id pairs, so that the export does not load them item by item.
 */
@Repository
@RequiredArgsConstructor
public class ProjectExportRepository {

    /** A link between an item and a value: a tag name, a follower's user id or an actor id. */
    public record Link(Long itemId, Object value) {
    }

    private final EntityManager entityManager;

    public List<Feature> features(Long projectId) {
        return list("select f from Feature f where f.project.id = :projectId order by f.rank, f.id", Feature.class,
                projectId);
    }

    public List<Actor> actors(Long projectId) {
        return list("select a from Actor a where a.project.id = :projectId order by a.uid, a.id", Actor.class,
                projectId);
    }

    public List<Story> stories(Long projectId) {
        return list("select s from Story s where s.project.id = :projectId order by s.id", Story.class, projectId);
    }

    public List<Task> tasks(Long projectId) {
        return list("select t from Task t where t.project.id = :projectId order by t.id", Task.class, projectId);
    }

    public List<AcceptanceTest> acceptanceTests(Long projectId) {
        return list("select a from AcceptanceTest a where a.project.id = :projectId order by a.story.id, a.rank, a.id",
                AcceptanceTest.class, projectId);
    }

    public List<Comment> comments(Long projectId) {
        return list("select c from Comment c where c.project.id = :projectId order by c.id", Comment.class,
                projectId);
    }

    public List<Tag> tags(Long projectId) {
        return list("select t from Tag t where t.project.id = :projectId order by t.nameKey", Tag.class, projectId);
    }

    public List<DocPage> docPages(Long projectId) {
        return list("select p from DocPage p where p.project.id = :projectId order by p.id", DocPage.class,
                projectId);
    }

    public List<ItemAttachment> attachments(Long projectId) {
        return list("select a from ItemAttachment a where a.project.id = :projectId order by a.id",
                ItemAttachment.class, projectId);
    }

    public List<DocAttachment> docAttachments(Long projectId) {
        return list("select a from DocAttachment a where a.project.id = :projectId order by a.id",
                DocAttachment.class, projectId);
    }

    public List<Link> storyTags(Long projectId) {
        return links("select s.id, t.name from Story s join s.tags t where s.project.id = :projectId"
                + " order by s.id, t.nameKey", projectId);
    }

    public List<Link> taskTags(Long projectId) {
        return links("select k.id, t.name from Task k join k.tags t where k.project.id = :projectId"
                + " order by k.id, t.nameKey", projectId);
    }

    public List<Link> featureTags(Long projectId) {
        return links("select f.id, t.name from Feature f join f.tags t where f.project.id = :projectId"
                + " order by f.id, t.nameKey", projectId);
    }

    public List<Link> storyFollowers(Long projectId) {
        return links("select f.story.id, f.user.id from StoryFollower f where f.story.project.id = :projectId"
                + " order by f.story.id, f.user.id", projectId);
    }

    public List<Link> storyActors(Long projectId) {
        return links("select s.id, a.id from Story s join s.actors a where s.project.id = :projectId"
                + " order by s.id, a.id", projectId);
    }

    private <T> List<T> list(String query, Class<T> type, Long projectId) {
        return entityManager.createQuery(query, type).setParameter("projectId", projectId).getResultList();
    }

    private List<Link> links(String query, Long projectId) {
        return entityManager.createQuery(query, Object[].class).setParameter("projectId", projectId)
                .getResultList().stream()
                .map(row -> new Link((Long) row[0], row[1]))
                .toList();
    }
}
