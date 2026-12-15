// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.repository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import java.util.Collection;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;
import org.tbounsiar.kanop.api.model.DocPage;
import org.tbounsiar.kanop.api.model.DocPageSearchText;
import org.tbounsiar.kanop.api.model.Feature;
import org.tbounsiar.kanop.api.model.FeatureSearchText;
import org.tbounsiar.kanop.api.model.SearchText;
import org.tbounsiar.kanop.api.model.Story;
import org.tbounsiar.kanop.api.model.StorySearchText;
import org.tbounsiar.kanop.api.model.Task;
import org.tbounsiar.kanop.api.model.TaskSearchText;

/**
 * Global search over stories, tasks, features and documentation pages, by name and by description or body,
 * through their folded copies (SearchText). The statement is built from fixed fragments (one LIKE per word,
 * the uid clause and the project filter when there are some); every value is a bound parameter.
 */
@Repository
@RequiredArgsConstructor
public class SearchRepository {

    /**
     * wordPatterns: LIKE patterns over the folded name or text, all required; startPattern ranks the names
     * starting with the query first; uid (and projectKey with it) also matches the item with that uid, ranked
     * first. inProjectId / inProjectKey, when set, keep the items of that project only; inProjectIds, when set and
     * not empty, keeps the items of those projects only (a personal access token limited to them).
     */
    public record Criteria(List<String> wordPatterns, String startPattern, Integer uid, String projectKey,
                           Long inProjectId, String inProjectKey, Collection<Long> inProjectIds) {
    }

    private static final String ESCAPE = " escape '\\'";

    // ProjectSecurity.canRead for a non-administrator: public projects, and those the user owns through
    // the team, has a project role in, or is in the team of.
    private static final String READABLE = """
            (p.privateProject = false or p.team.owner.id = :userId
             or exists (select 1 from ProjectMember m where m.project = p and m.user.id = :userId)
             or exists (select 1 from TeamMember tm where tm.team = p.team and tm.user.id = :userId))""";

    // The same rule for the projects of documentation pages, whose project may be null (a page of a space): no
    // implicit join through p, which would drop those pages. Space pages are read by the space members.
    private static final String PAGE_READABLE = """
            ((p.id is not null and (p.privateProject = false
              or exists (select 1 from Team t where t.id = p.team.id and t.owner.id = :userId)
              or exists (select 1 from ProjectMember m where m.project = p and m.user.id = :userId)
              or exists (select 1 from TeamMember tm where tm.team.id = p.team.id and tm.user.id = :userId)))
             or exists (select 1 from DocSpaceMember sm where sm.space = s and sm.user.id = :userId))""";

    private final EntityManager entityManager;

    /**
     * Each word is looked for in the name or the description (a page: the title or the body); items whose name
     * holds every word come first. readerId null: every project (administrator). Reads max items from offset.
     */
    public List<Story> stories(Criteria criteria, Long readerId, int offset, int max) {
        return find(Story.class, StorySearchText.class, "", criteria, readerId, offset, max);
    }

    public List<Task> tasks(Criteria criteria, Long readerId, int offset, int max) {
        return find(Task.class, TaskSearchText.class, " left join fetch i.story", criteria, readerId, offset, max);
    }

    public List<Feature> features(Criteria criteria, Long readerId, int offset, int max) {
        return find(Feature.class, FeatureSearchText.class, "", criteria, readerId, offset, max);
    }

    public List<DocPage> pages(Criteria criteria, Long readerId, int offset, int max) {
        return find(DocPage.class, DocPageSearchText.class, "", criteria, readerId, offset, max, true);
    }

    /** Every word in the folded name, or with text set, every word in the folded name or the folded text. */
    private static String allWords(int count, boolean text) {
        StringBuilder words = new StringBuilder();
        for (int index = 0; index < count; index++) {
            String like = " like :w" + index + ESCAPE;
            String word = text ? "(f.name" + like + " or f.text" + like + ")" : "f.name" + like;
            words.append(index == 0 ? "" : " and ").append(word);
        }
        return "(" + words + ")";
    }

    private <T> List<T> find(Class<T> type, Class<? extends SearchText> textType, String fetch, Criteria criteria,
                             Long readerId, int offset, int max) {
        return find(type, textType, fetch, criteria, readerId, offset, max, false);
    }

    // pages: the items are documentation pages, of a project or of a space (s). The key of the container is
    // matched for the uid and the key filter; the project id filters keep project pages only.
    private <T> List<T> find(Class<T> type, Class<? extends SearchText> textType, String fetch, Criteria criteria,
                             Long readerId, int offset, int max, boolean pages) {
        String key = pages ? "coalesce(p.pkey, s.pkey)" : "p.pkey";
        int wordCount = criteria.wordPatterns().size();
        String words = allWords(wordCount, true);
        String uid = criteria.uid() == null ? null
                : "(i.uid = :uid" + (criteria.projectKey() == null ? "" : " and " + key + " = :key") + ")";
        String match = uid == null ? words : "(" + uid + " or " + words + ")";
        String rank = "case" + (uid == null ? "" : " when " + uid + " then 0")
                + " when f.name like :start" + ESCAPE + " then 1"
                + " when " + allWords(wordCount, false) + " then 2"
                + " else 3 end";
        String scope = (readerId == null ? "" : (pages ? PAGE_READABLE : READABLE) + " and ")
                + (criteria.inProjectId() == null ? "" : "p.id = :inProjectId and ")
                + (criteria.inProjectKey() == null ? "" : key + " = :inProjectKey and ")
                + (criteria.inProjectIds() == null ? "" : "p.id in :inProjectIds and ");
        String container = pages ? " left join fetch i.project p left join fetch i.space s" : " join fetch i.project p";
        String jpql = "select i from " + type.getSimpleName() + " i" + container + fetch
                + " join " + textType.getSimpleName() + " f on f.id = i.id"
                + " where " + scope + match + " order by " + rank + ", i.id desc";
        TypedQuery<T> query = entityManager.createQuery(jpql, type)
                .setParameter("start", criteria.startPattern())
                .setFirstResult(offset)
                .setMaxResults(max);
        for (int index = 0; index < wordCount; index++) {
            query.setParameter("w" + index, criteria.wordPatterns().get(index));
        }
        if (uid != null) {
            query.setParameter("uid", criteria.uid());
            if (criteria.projectKey() != null) {
                query.setParameter("key", criteria.projectKey());
            }
        }
        if (readerId != null) {
            query.setParameter("userId", readerId);
        }
        if (criteria.inProjectId() != null) {
            query.setParameter("inProjectId", criteria.inProjectId());
        }
        if (criteria.inProjectKey() != null) {
            query.setParameter("inProjectKey", criteria.inProjectKey());
        }
        if (criteria.inProjectIds() != null) {
            query.setParameter("inProjectIds", criteria.inProjectIds());
        }
        return query.getResultList();
    }
}
