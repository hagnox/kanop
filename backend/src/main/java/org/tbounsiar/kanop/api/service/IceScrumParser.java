// SPDX-License-Identifier: AGPL-3.0-only
package org.tbounsiar.kanop.api.service;

import static org.tbounsiar.kanop.api.service.IceScrumValues.integer;
import static org.tbounsiar.kanop.api.service.IceScrumValues.number;
import static org.tbounsiar.kanop.api.service.IceScrumValues.text;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import org.tbounsiar.kanop.api.dto.ImportIssue;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.MemberData;
import org.tbounsiar.kanop.api.dto.ProjectExportDocument.UserData;
import org.tbounsiar.kanop.api.model.AttachmentTargetType;
import org.tbounsiar.kanop.api.model.CommentTargetType;
import org.tbounsiar.kanop.api.model.ProjectRole;
import org.tbounsiar.kanop.api.model.TeamRole;
import org.tbounsiar.kanop.api.service.IceScrumFile.RawAttachment;
import org.tbounsiar.kanop.api.service.IceScrumFile.RawComment;
import org.tbounsiar.kanop.api.service.IceScrumFile.RawRelease;
import org.tbounsiar.kanop.api.service.IceScrumFile.RawSprint;
import org.tbounsiar.kanop.api.service.IceScrumFile.RawStory;
import org.tbounsiar.kanop.api.service.IceScrumFile.RawTask;
import org.tbounsiar.kanop.api.service.IceScrumFile.RawTest;

/**
 * Reads the {@code <project>} of an iceScrum export into an {@link IceScrumFile}. Elements Kanop has no use for
 * (activities, cliches, user preferences, passwords...) are skipped without being kept.
 */
final class IceScrumParser {

    // An iceScrum element has about 40 text children; the caps keep crafted files from filling the memory with
    // elements nothing reads.
    private static final int MAX_FIELDS = 100;
    private static final int MAX_ACTOR_REFERENCES = 1000;
    private static final int MAX_USER_REFERENCES = ProjectExportDocument.MAX_USERS;

    private final XMLStreamReader reader;
    private final IceScrumFile file;

    private IceScrumParser(XMLStreamReader reader, IceScrumFile file) {
        this.reader = reader;
        this.file = file;
    }

    /** Reads the {@code <project>} element the reader is on into {@code file}. */
    static void project(XMLStreamReader reader, IceScrumFile file) throws XMLStreamException {
        new IceScrumParser(reader, file).project();
    }

    /** Adds to a set of references, past {@code max} the rest is ignored: more than Kanop keeps anyway. */
    private static <T> void keep(Set<T> references, T reference, int max) {
        if (references.size() < max) {
            references.add(reference);
        }
    }

    /** Skips the current element and all it holds. */
    static void skip(XMLStreamReader reader) throws XMLStreamException {
        int depth = 1;
        while (depth > 0) {
            int event = reader.next();
            if (event == XMLStreamConstants.START_ELEMENT) {
                depth++;
            } else if (event == XMLStreamConstants.END_ELEMENT) {
                depth--;
            }
        }
    }

    private void project() throws XMLStreamException {
        Map<String, String> fields = new HashMap<>();
        while (reader.nextTag() == XMLStreamConstants.START_ELEMENT) {
            String name = reader.getLocalName();
            switch (name) {
                case "preferences" -> file.preferences = fields();
                case "teams" -> each("team", this::team);
                case "productOwners" -> each("user", () -> file.role(user(), ProjectRole.PRODUCT_OWNER));
                case "stakeHolders" -> each("user", () -> file.role(user(), ProjectRole.STAKEHOLDER));
                case "features" -> each("feature", this::feature);
                case "actors" -> each("actor", this::actor);
                case "stories" -> each("story", () -> story(null));
                case "releases" -> each("release", this::release);
                case "attachments" -> each("attachment", () -> attachment(null, 0));
                case "hooks", "simpleProjectApps", "timeBoxNotesTemplates" -> {
                    if (children() > 0) {
                        file.dropped(switch (name) {
                            case "hooks" -> ImportIssue.ICESCRUM_HOOKS;
                            case "simpleProjectApps" -> ImportIssue.ICESCRUM_APPS;
                            default -> ImportIssue.ICESCRUM_NOTES_TEMPLATES;
                        });
                    }
                }
                case "activities", "cliches" -> skip(reader);
                default -> leaf(name, fields);
            }
        }
        file.project = fields;
    }

    private void team() throws XMLStreamException {
        if (file.team != null) {
            file.dropped(ImportIssue.ICESCRUM_TEAMS);
            skip(reader);
            return;
        }
        Map<String, String> fields = new HashMap<>();
        Set<String> scrumMasters = new LinkedHashSet<>();
        List<Long> members = new ArrayList<>();
        while (reader.nextTag() == XMLStreamConstants.START_ELEMENT) {
            String name = reader.getLocalName();
            switch (name) {
                case "scrumMasters" -> each("user", () -> keep(scrumMasters, reference("uid"), MAX_USER_REFERENCES));
                case "members" -> each("user", () -> file.add(members, user(), "team members"));
                case "owner" -> each("user", () -> file.teamOwnerId = user());
                default -> leaf(name, fields);
            }
        }
        file.team = fields;
        for (Long member : members) {
            boolean scrumMaster = scrumMasters.contains(file.uidByUser.get(member));
            file.add(file.members, new MemberData(member,
                    scrumMaster ? TeamRole.SCRUM_MASTER : TeamRole.TEAM_MEMBER, null), "team members");
        }
    }

    /** A full user, kept once per uid; its password, preferences and account settings are never kept. */
    private Long user() throws XMLStreamException {
        String uid = reader.getAttributeValue(null, "uid");
        Map<String, String> fields = new HashMap<>();
        while (reader.nextTag() == XMLStreamConstants.START_ELEMENT) {
            String name = reader.getLocalName();
            switch (name) {
                case "id", "username", "email", "firstName", "lastName" -> leaf(name, fields);
                default -> skip(reader);
            }
        }
        return file.user(uid, number(fields.get("id")), new UserData(null, text(fields, "username"),
                text(fields, "email"), text(fields, "firstName"), text(fields, "lastName")));
    }

    private void release() throws XMLStreamException {
        long id = file.releaseId(reader.getAttributeValue(null, "id"));
        Map<String, String> fields = new HashMap<>();
        while (reader.nextTag() == XMLStreamConstants.START_ELEMENT) {
            String name = reader.getLocalName();
            switch (name) {
                case "sprints" -> each("sprint", () -> sprint(id));
                case "features" -> each("feature", () -> {
                    Integer uid = integer(reference("uid"));
                    if (uid != null) {
                        file.put(file.featureRelease, uid, id, "feature references");
                    }
                });
                case "attachments" -> each("attachment", () -> attachment(AttachmentTargetType.RELEASE, id));
                case "cliches" -> skip(reader);
                default -> leaf(name, fields);
            }
        }
        file.add(file.releases, new RawRelease(id, fields), "releases");
    }

    private void sprint(long releaseId) throws XMLStreamException {
        long id = file.sprintId(reader.getAttributeValue(null, "id"));
        Map<String, String> fields = new HashMap<>();
        while (reader.nextTag() == XMLStreamConstants.START_ELEMENT) {
            String name = reader.getLocalName();
            switch (name) {
                case "stories" -> each("story", () -> story(id));
                case "tasks" -> each("task", () -> task(null, id));
                case "attachments" -> each("attachment", () -> attachment(AttachmentTargetType.SPRINT, id));
                case "cliches" -> skip(reader);
                default -> leaf(name, fields);
            }
        }
        file.add(file.sprints, new RawSprint(id, releaseId, fields), "sprints");
    }

    private void feature() throws XMLStreamException {
        int uid = uid("feature");
        Map<String, String> fields = new HashMap<>();
        while (reader.nextTag() == XMLStreamConstants.START_ELEMENT) {
            String name = reader.getLocalName();
            switch (name) {
                case "comments" -> each("comment", () -> comment(CommentTargetType.FEATURE, uid));
                case "attachments" -> each("attachment", () -> attachment(AttachmentTargetType.FEATURE, uid));
                case "activities", "stories" -> skip(reader);
                default -> leaf(name, fields);
            }
        }
        file.put(file.features, uid, fields, "features");
    }

    private void actor() throws XMLStreamException {
        int uid = uid("actor");
        file.put(file.actors, uid, text(fields().get("name")), "actors");
    }

    private void story(Long sprintId) throws XMLStreamException {
        int uid = uid("story");
        Map<String, String> fields = new HashMap<>();
        Map<String, String> refs = new HashMap<>();
        Set<Integer> actors = new LinkedHashSet<>();
        Set<String> followers = new LinkedHashSet<>();
        while (reader.nextTag() == XMLStreamConstants.START_ELEMENT) {
            String name = reader.getLocalName();
            switch (name) {
                case "creator", "feature", "dependsOn" -> refs.put(name, reference("uid"));
                case "actor" -> actorReference(actors);
                case "actors" -> each("actor", () -> actorReference(actors));
                case "followers" -> each("user", () -> keep(followers, reference("uid"), MAX_USER_REFERENCES));
                case "comments" -> each("comment", () -> comment(CommentTargetType.STORY, uid));
                case "acceptanceTests" -> each("acceptanceTest", () -> acceptanceTest(uid));
                case "tasks" -> each("task", () -> task(uid, sprintId));
                case "attachments" -> each("attachment", () -> attachment(AttachmentTargetType.STORY, uid));
                case "activities" -> skip(reader);
                default -> leaf(name, fields);
            }
        }
        file.add(file.stories, new RawStory(uid, sprintId, fields, refs, actors, followers), "stories");
    }

    private void actorReference(Set<Integer> actors) throws XMLStreamException {
        Integer actor = integer(reference("uid"));
        if (actor != null) {
            keep(actors, actor, MAX_ACTOR_REFERENCES);
        }
    }

    private void task(Integer storyUid, Long enclosingSprint) throws XMLStreamException {
        int uid = uid("task");
        Map<String, String> fields = new HashMap<>();
        Map<String, String> refs = new HashMap<>();
        String sprint = null;
        while (reader.nextTag() == XMLStreamConstants.START_ELEMENT) {
            String name = reader.getLocalName();
            switch (name) {
                case "creator", "responsible" -> refs.put(name, reference("uid"));
                case "sprint" -> sprint = reference("id");
                case "comments" -> each("comment", () -> comment(CommentTargetType.TASK, uid));
                case "attachments" -> each("attachment", () -> attachment(AttachmentTargetType.TASK, uid));
                case "activities" -> skip(reader);
                default -> leaf(name, fields);
            }
        }
        file.add(file.tasks, new RawTask(uid, storyUid, sprint, enclosingSprint, fields, refs), "tasks");
    }

    private void acceptanceTest(int storyUid) throws XMLStreamException {
        int uid = uid("acceptanceTest");
        Map<String, String> fields = new HashMap<>();
        String creator = null;
        while (reader.nextTag() == XMLStreamConstants.START_ELEMENT) {
            String name = reader.getLocalName();
            switch (name) {
                case "creator" -> creator = reference("uid");
                case "activities" -> skip(reader);
                default -> leaf(name, fields);
            }
        }
        file.add(file.acceptanceTests, new RawTest(uid, storyUid, fields, creator), "acceptance tests");
    }

    private void comment(CommentTargetType type, int targetUid) throws XMLStreamException {
        file.add(file.comments, new RawComment(type, targetUid, fields()), "comments");
    }

    private void attachment(AttachmentTargetType type, long target) throws XMLStreamException {
        String id = reader.getAttributeValue(null, "id");
        Map<String, String> fields = fields();
        if (text(fields, "url") != null) {
            file.dropped(ImportIssue.ICESCRUM_LINK_ATTACHMENTS);
        } else if (type == null) {
            file.dropped(ImportIssue.ICESCRUM_PROJECT_ATTACHMENTS);
        } else {
            file.add(file.attachments, new RawAttachment(id, type, target, fields), "attachments");
        }
    }

    @FunctionalInterface
    private interface Step {
        void run() throws XMLStreamException;
    }

    /** Calls {@code step} on every {@code child} element of the current one; other children are skipped. */
    private void each(String child, Step step) throws XMLStreamException {
        while (reader.nextTag() == XMLStreamConstants.START_ELEMENT) {
            if (child.equals(reader.getLocalName())) {
                step.run();
            } else {
                skip(reader);
            }
        }
    }

    /** The text elements of the current one. */
    private Map<String, String> fields() throws XMLStreamException {
        Map<String, String> fields = new HashMap<>();
        while (reader.nextTag() == XMLStreamConstants.START_ELEMENT) {
            leaf(reader.getLocalName(), fields);
        }
        return fields;
    }

    /** A text element; one holding elements (a plugin's addition) is skipped. */
    private void leaf(String name, Map<String, String> fields) throws XMLStreamException {
        StringBuilder text = new StringBuilder();
        int depth = 1;
        boolean nested = false;
        while (depth > 0) {
            int event = reader.next();
            switch (event) {
                case XMLStreamConstants.START_ELEMENT -> {
                    depth++;
                    nested = true;
                }
                case XMLStreamConstants.END_ELEMENT -> depth--;
                case XMLStreamConstants.CHARACTERS, XMLStreamConstants.CDATA, XMLStreamConstants.SPACE -> {
                    if (depth == 1) {
                        text.append(reader.getText());
                    }
                }
                default -> {
                }
            }
        }
        if (!nested && (fields.containsKey(name) || fields.size() < MAX_FIELDS)) {
            fields.put(name, text.toString());
        }
    }

    /** The attribute of a reference element such as {@code <creator uid="3"/>}, whose content is skipped. */
    private String reference(String attribute) throws XMLStreamException {
        String value = reader.getAttributeValue(null, attribute);
        skip(reader);
        return value;
    }

    private int children() throws XMLStreamException {
        int count = 0;
        while (reader.nextTag() == XMLStreamConstants.START_ELEMENT) {
            count++;
            skip(reader);
        }
        return count;
    }

    private int uid(String element) throws XMLStreamException {
        Integer uid = integer(reader.getAttributeValue(null, "uid"));
        if (uid == null || uid < 1) {
            throw new XMLStreamException("A <" + element + "> has no valid uid", reader.getLocation());
        }
        return uid;
    }
}
