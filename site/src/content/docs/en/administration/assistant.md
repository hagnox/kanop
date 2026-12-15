---
title: Assistant
description: Connect a model provider for the built-in assistant, give consent to send project content, limit it to some projects and cap its usage.
---

The built-in assistant answers questions about a project and prepares changes, with the rights of the person
using it. It needs a model provider, which an administrator sets up in **Settings → Instance → Assistant**. Once
it is turned on, users open it from the top bar, see [Assistant](/en/user-guide/assistant/) in the user guide.

The set-up takes four steps: choose the provider and save, test the connection, give the consent, then switch
on **Turn the assistant on**. A provider that needs an API key also needs an encryption key on the server, see
[API key](#api-key).

![Assistant page: Anthropic provider with a saved key, two allowed projects, a monthly cap of 5,000 requests with its meter, and the consent given for the provider's host](../../../../assets/screenshots/en/light/assistant.png)

## Model provider

| Provider | Base URL | API key |
| --- | --- | --- |
| OpenAI-compatible | the API root, ending with `/v1`, for example `https://api.openai.com/v1` or a local server | optional, local servers often have none |
| Anthropic | `https://api.anthropic.com`, or the address of your proxy | required |
| Ollama (local) | the Ollama server, for example `http://ollama.internal:11434` | optional, for a proxy in front of Ollama |

The base URL uses https. Plain http is accepted only for a server on your own network: Kanop refuses it towards a
public address, so a key never crosses the internet in clear. The model is the name the provider knows, as it
appears in the provider's model list.

## API key

The key is write-only. Once saved, the page shows **Key saved** with **Replace** and **Delete key**, never the
key itself: the API does not return it, the logs do not contain it and MCP cannot reach it.

Kanop stores the key encrypted with `KANOP_ASSISTANT_ENCRYPTION_KEY`, or `KANOP_SCM_ENCRYPTION_KEY` when that one
is not set (see [Configuration](/en/administration/configuration/)). Without either, Kanop cannot store an API
key, and a malformed value stops Kanop at startup. If the encryption key changes, the stored API key can no
longer be read: enter it again.

Choosing another provider, or a base URL on another host, deletes the saved key when you save, unless you enter the
key of the new one. The page warns you before.

## Test the connection

**Test connection** asks the provider whether it accepts the key and offers the model, and shows the result next
to the button. It tests the saved settings, so save your changes first. The test sends no project content.

| Result | What to check |
| --- | --- |
| Connection works | nothing |
| The provider refused the API key | the key, or the provider it belongs to |
| The provider does not know this model or path | the model name and the base URL, `/v1` included for OpenAI-compatible |
| The provider does not offer this model | the model name |
| The provider cannot be reached, or did not answer in time | the base URL, the network, a proxy or firewall |
| The secure connection to the provider failed | the provider's certificate, or the trust store of the server |
| The provider redirected the request | enter the final URL: redirects are not followed |
| The provider's answer is not what was expected | the base URL |
| The provider refused the request | the status and error code shown after it, often a quota or a limit of the account |
| The provider failed to answer | an incident at the provider: try again later |

When the provider answers with an HTTP status or an error code, they are shown after the result. The provider's own
message never is, because some providers repeat the key in it.

## Consent and activation

:::caution
When someone uses the assistant, their questions and the project content read for them (stories, tasks,
comments, documents) are sent to the provider. Check that this complies with your organisation's rules before
you give the consent.
:::

Before switching on **Turn the assistant on**, an administrator ticks the consent that names the provider's address: scheme,
host and port. The page then shows who gave it and when.

The consent belongs to that address. Another host, scheme or port asks for it again before the assistant can be
turned on; another path on the same host keeps it. Each consent and each change of these settings is recorded in
the [audit log](/en/administration/audit-log/).

## Allowed projects

With no project chosen, the assistant works in every project. With some projects chosen, it refuses to help in the
others. Either way it only reaches what the user can already see and do. The list offers the projects you can see
as an administrator.

## Usage cap

The cap limits what the whole instance sends to the provider, counted in requests or in tokens, per day, week or
month. Periods follow the calendar in the time zone of `KANOP_REPORTS_TIME_ZONE`, or of the server when it is
empty, and weeks start on Monday. Leave the cap empty for no limit. Changing the unit or the period starts the
count again. The meter shows the count of the current period and when it starts again.

## Time limits

A call to the provider gives up after 20 seconds, from the host lookup to the end of the answer, and a step of a
conversation, where the model may think longer, after 120 seconds. Change them with `KANOP_ASSISTANT_HTTP_TIMEOUT`
and `KANOP_ASSISTANT_CHAT_TIMEOUT`, see [Configuration](/en/administration/configuration/#forges-and-assistant).

## API, MCP and command line

| Operation | REST | MCP tool |
| --- | --- | --- |
| Read the settings, with the usage of the period; never the key | `GET /api/v1/admin/assistant-settings` | `get_assistant_settings` |
| Change the settings | `PUT /api/v1/admin/assistant-settings` | `update_assistant_settings` |
| Remove the stored API key | `DELETE /api/v1/admin/assistant-settings/api-key` | |
| Test the connection | `POST /api/v1/admin/assistant-settings/test` | `test_assistant_connection` |

All are for administrators. The API key and the consent are given only on this page or through REST, never through
MCP, so a token used by an MCP client cannot send project content to a new provider. Through MCP, changing the
provider or its host still removes the stored key, and a new address withdraws the consent. From the command line,
`kanop call get_assistant_settings` reads the settings.
