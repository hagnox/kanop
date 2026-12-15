---
title: Assistant
description: Ask the built-in assistant about a project and let it prepare changes that you confirm one by one, with your own rights.
---

The assistant answers questions about the project you have open and prepares changes for you. It acts with your
rights: it reads only what you can read, and a change it prepares runs only if you could make it yourself. An
administrator connects it to a model provider first (see [Assistant](/en/administration/assistant/)); until then
the top bar has no **Assistant** button.

![Assistant panel beside the backlog: a question answered from the stories, then a rename of a story waiting for confirmation with the name before and after](../../../../assets/screenshots/en/light/assistant-panel.png)

## Open and close

Click the **Assistant** button in the top bar, between the search and the notifications, or press `]` when you are not
typing in a field. The same button, `]`, Escape or **Close the assistant** closes it. On a wide screen the panel sits
on the right and the page narrows beside it; on a smaller one it opens over the page, and on a phone it fills the
screen. Closing the panel keeps the conversation.

## Context

Under the title, chips show what is sent with your messages: the project you have open and, on the task board, the
sprint it shows. Remove a chip to leave it out. Without a project the assistant can only talk: it cannot read or
change any item.

A conversation belongs to the project it started on. Opening another project shows that project's latest
conversation, or a new one.

## Ask

Type your question and press Enter; Shift+Enter starts a new line. An empty conversation suggests a few questions
to start from, such as "Which tasks are blocked, and who holds them?".

While the assistant works, the panel says what it reads, such as the stories, and offers **Stop**. **Stop** only stops
showing the answer: what the assistant already did is kept and shows when the conversation is read again.

Each read is listed in the conversation, with links to the stories, features and tasks the assistant looked at. A
link opens the item's details.

## Confirm a change

The assistant never changes anything on its own. Each change it prepares shows as a card: what it does, the item,
and each value before and after. **Confirm** runs it, **Cancel** drops it, and the assistant is told either way. A deletion
names the item and its button says **Delete**. Sending a new message cancels the changes still waiting.

A confirmed change is recorded in the item's history and in the audit log as made by you, through the assistant.

## When it does not answer

| Message | What to do |
| --- | --- |
| The assistant is turned off on this instance | ask an administrator |
| The assistant is not allowed on this project | go on without the project, or ask an administrator to allow it |
| The usage limit of the assistant is reached | wait for the date shown, when the count starts again |
| The model provider did not answer | click **Retry**: your message is kept |
| This conversation is full | start a new conversation |
| Refused by your rights | the change needs a role you do not have in this project |

## New conversation and deletion

The **New conversation** button (a pen) starts a new conversation on the same project. **Delete the
conversation** (a bin) deletes the conversation shown and its messages, after a confirmation; the changes it made stay. While a change waits for your answer,
confirm or cancel it first.
