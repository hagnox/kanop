# Kanop CLI

`kanop` drives a Kanop server from a terminal or a script. It is a thin client of the server's MCP endpoint (`/mcp`): every MCP tool is a command, with the same permissions as the user who owns the token. Commands and flags are generated from the server's tool list, so new tools show up without a CLI release.

Requires Node.js 24 or later. No runtime dependencies: TypeScript and Vitest are only needed to build and test it. It is not published on the npm registry; the release archives carry it as `cli/kanop-cli-<version>.tgz`.

## Install

From the unpacked release folder, with `<version>` the version in the file name under `cli/`:

```bash
npm install -g ./cli/kanop-cli-<version>.tgz
```

From the repository:

```bash
cd cli
npm install
npm run build
npm link        # puts `kanop` on the PATH
```

To skip `npm link`, run `node dist/cli.js` from `cli/` in place of `kanop`.

## Log in

The server must have **Personal access tokens** and **MCP server** turned on in **Settings → Instance → Access**;
both are off on a new installation, and commands then stop with `PERSONAL_TOKENS_DISABLED` or
`MCP_SERVER_DISABLED`.

With an account that has a password, the CLI signs in like the browser, creates a personal access token with the `kanop.mcp` and `kanop.api` scopes (named `kanop-cli <profile> <date>`, server default expiry; `--token-name` and `--expires-in-days` change them), then signs out. The password is never stored.

```bash
kanop login --url https://kanop.example.org --username alice --password-stdin < password.txt
kanop whoami
```

Otherwise create the token in Kanop (**Settings → My account → Access tokens**) with the `kanop.mcp` scope, plus `kanop.api` for `kanop user set-password`:

```bash
kanop login --url https://kanop.example.org --token-stdin < token.txt
```

Passwords and tokens are read from stdin only, so they do not end up in the shell history. The token is checked against the server, then stored in `config.json` under `%APPDATA%\kanop` on Windows, `$XDG_CONFIG_HOME/kanop` or `~/.config/kanop` elsewhere. On Linux and macOS the file is created with mode 0600. Windows ignores that mode: the file is protected only by the default permissions of your profile directory, so keep the token out of shared accounts or use `KANOP_TOKEN` from a secret store. `kanop logout` removes the selected profile and deletes the file when the last profile is gone. The CLI never prints the token.

`KANOP_URL` and `KANOP_TOKEN` override the config file, which suits CI jobs and agents. `--url` overrides the URL for one command. A token from the config file is only sent to the URL it was logged in to (same scheme, host, port and path): with another `--url` or `KANOP_URL` the command stops with `URL_MISMATCH` before sending anything. Log in to that server under another profile, or pass its token in `KANOP_TOKEN`. `KANOP_CONFIG_DIR` and `KANOP_CACHE_DIR` move the config and cache directories.

## Profiles

A profile is one saved login: a URL, a token and a default project. Without `--profile` the CLI uses the default profile. Use named profiles for several servers, or several users of one server:

```bash
kanop login --profile admin --url https://kanop.example.org --token-stdin < admin-token.txt
kanop --profile admin whoami
kanop profiles       # names, servers and default projects, never the tokens
```

`--profile` is accepted anywhere on the command line, and `KANOP_PROFILE` sets it for a shell or a job. Profile names use letters, digits, `-` and `_`, up to 32 characters. All profiles live in the same `config.json`; `KANOP_URL` and `KANOP_TOKEN` still win over the selected profile.

## Project

`--project` takes a numeric id or a project key such as `PAY`. Keys are resolved with `list_projects` and cached like the tool list. An unknown key reloads the cache once before failing with `PROJECT_NOT_FOUND`.

Set a default project to drop `--project` from every command:

```bash
kanop use PAY        # stored in the config file
kanop use            # shows the default project
kanop use --clear
```

`KANOP_PROJECT` overrides the stored default, and `--project` overrides both.

`--space` takes a documentation space id or key the same way. Space keys are looked up with `list_doc_spaces` on each call, without a cache.

## Commands

```bash
kanop help              # all commands with a one-line description
kanop tools             # raw tool names
kanop schema story create   # flags of one command (or: kanop story create --help)
kanop story --help          # the verbs of one group
```

Aliases are derived from tool names: `create_story` is `kanop story create`, `update_task_state` is `kanop task update-state`, `return_story_to_sandbox` is `kanop story return-to-sandbox`. When several tools list the same thing, an id flag picks the tool: `list_sprint_tasks` is `kanop task list --sprint 12`, `list_story_tasks` is `kanop task list --story 40`. Any tool can also be called by name: `kanop call create_story --projectId 3 ...`. A generated group named like a built-in command (`login`, `use`...) is dropped; such a tool is reachable with `kanop call`, and `KANOP_DEBUG=1` lists the dropped ones.

Flags go after the command: `kanop task update --project PAY --task 12`. A flag written before the group (`kanop --project PAY task update ...`) is refused with exit code 2, since the CLI only knows whether a flag takes a value once it knows the command. `--help` or `--version` alone, and `--profile`, are the exceptions.

Flags come from the tool parameters. `projectId` can be written `--project`, `--project-id` or `--projectId`. Enum values are checked before the call and are case-insensitive. Booleans are `--flag`, `--no-flag` or `--flag true|false`; a boolean the server marks required is sent as false when omitted. Id flags also take references: `--story PAY-41`, `--task PAY-T88`, `--sprint S7` (or `current`, `next`, `last`), `--release R2`; a number is still an id and the server resolves the reference inside the project. A single id or reference can be given as a positional argument (`kanop story get PAY-7` is `--story PAY-7`) when the command has exactly one required id besides the project. Lists are `a,b` or a repeated flag, lists of objects are JSON (an object or an array, also from `@file` or `-`), dates are `yyyy-mm-dd`. A text value of `@file` reads the file (up to 1 MB), `@base64:file` sends a binary file base64-encoded (up to 32 MB, the largest export `import_project` takes), `-` reads stdin, and `@@x` passes the literal `@x` (see Security for the paths `@file` accepts).

The tool list is cached for one hour in the user cache directory (`%LOCALAPPDATA%\kanop\cache`, `~/.cache/kanop`, `~/Library/Caches/kanop`). `--refresh` reloads it, `KANOP_CACHE_TTL` sets the duration in seconds.

## Examples

These commands illustrate separate operations. Replace `PAY`, the IDs and references with values from your project. `41` is a database ID and `PAY-41` is a project reference. They can identify different stories. The creation example reads the description from `reset.md` in the current directory.

```bash
kanop project list
kanop use PAY
kanop story create --name "Reset password" --type user_story --description @reset.md
kanop story list --bucket backlog --fields id,uid,name,effort
kanop story accept --story 41
kanop story estimate --story 41 --effort 5
kanop sprint list --state in_progress -q
kanop story plan --story PAY-41 --sprint next
kanop task create --story 41 --name "Mail template" --estimation 2
kanop task list --sprint current
kanop task update-state --task 88 --state in_progress
git log -1 --format=%B | kanop comment add --project PAY --target-type story --target 41 --body -
```

## Output and errors

Lists print as tab-separated values with a header line, aligned when the output is a terminal. Only short columns are shown by default, with the `ref` column (`S7`, `PAY-41`, `PAY-T88`) right after the id; `--fields id,name,creator.username` picks columns, `--json` prints the full result, `-q` prints ids only. A single item prints as `key<TAB>value` lines. Line breaks inside a value show as `⏎` (`--json` keeps the raw text). A `--fields` path that no result resolves is a usage error listing the available top-level fields.

`--save <file>` writes the base64 `content` of a result to a new file and prints the rest of the result, for example `kanop project export --project PAY --save PAY.zip` or `kanop attachment get --project PAY --attachment 12 --save spec.pdf`. The file must be below the current directory and must not exist yet; secret-looking names (`.env*`, `.git/`, keys) are refused.

Errors are one line on stderr, `CODE: message`, for example `FORBIDDEN: Access denied`; a code sent without a message prints as a generic text with the ids of the call (`STORY_NOT_FOUND: Story not found (projectId=1, storyId=99)`) or `USAGE: story create is missing --name, --type`. Exit codes:

| Code | Meaning |
| --- | --- |
| 0 | success |
| 1 | the tool returned an error, or the server refused the request (`HTTP_404`...) |
| 2 | usage error (unknown command or flag, a flag before the command, a missing command or verb, missing or invalid value, `HTTP_400`, `CONFIG_ERROR`) |
| 3 | authentication: not logged in, token rejected, missing `kanop.mcp` scope, `URL_MISMATCH`, `PLAIN_HTTP` |
| 4 | network: server unreachable, timeout (30 s), HTTP 5xx, `REDIRECT_REFUSED` |

## Security

- The token is never printed, never passed as a command-line argument, and never written to the cache: cache files carry only hashes of the server URL and token. `kanop logout` and replacing a token on the same profile both request revocation of the old token (`revoke_current_token`); logout also deletes the token-derived cache files. If the CLI warns that revocation failed, the local copy is already gone. Revoke the token in **Settings → My account → Access tokens**. The config file is written to a temporary file and renamed, and an unreadable or invalid one is reported (`CONFIG_ERROR`), never overwritten.
- A stored token goes only to the server it was logged in to, so a `--url` or `KANOP_URL` slipped into a command or a repository's environment cannot collect it. `KANOP_TOKEN` goes to the URL given with it.
- `@file` reads only relative paths inside the current directory, without `..`. Absolute paths and paths that leave the directory need `KANOP_ALLOW_FILE_READ=1` in the environment. There is no flag for it: text coming from an untrusted source, for example a story an agent copies into a command, could add the flag itself. Secret-looking files are never read, even with that variable: `.env*`, `.npmrc`, `.netrc`, `.git-credentials`, `.docker/config.json`, anything under `.git/`, `.ssh/`, `.aws/`, `.gnupg/` or `.kube/`, `id_*` keys, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.kdbx`.
- Plain http is refused (`PLAIN_HTTP`) for any host other than `localhost`, `127.0.0.0/8` and `[::1]`, before a token or a password is sent. `KANOP_INSECURE_HTTP=1` allows it; `kanop login` and `kanop user set-password` then warn.
- Redirects are never followed (`REDIRECT_REFUSED`): every request carries a token, a password or tool arguments.
- Control characters and bidi overrides in server text are printed escaped (`\x1b`, `\u202e`), so server data cannot drive the terminal; `--json` stays exact JSON.
- Passwords are read from stdin only, never stored, never printed, and never sent through MCP tools: `kanop user set-password --user <id|username> --password-stdin` (administrators) calls the REST API.

## Use from an LLM agent

The CLI costs fewer tokens than loading the MCP tool schemas into an agent. Give the agent a token through `KANOP_URL` and `KANOP_TOKEN`, then paste the output of this command into its prompt:

```bash
kanop help --compact
```

It prints the conventions and one line per command with its flags, for example:

```
story create --project N --name S --type USER_STORY|DEFECT|TECHNICAL [--description S] [--feature N] ...
task update-state --project N --task N --state TODO|IN_PROGRESS|DONE [--rank N]
```

The agent can then run commands, read the TSV output, and rely on the exit code and the `CODE: message` line when something fails.

## Development

```bash
npm test             # unit tests, with a fake MCP server
npm run test:watch   # same, rerun on change
npm run build        # compiles src/ to dist/ (tsc)
```

The code is plain TypeScript on Node built-ins. `main.ts` dispatches the command line; `commands.ts` derives the `group verb` aliases from tool names and `params.ts` turns tool input schemas into flags; `mcp.ts` is the JSON-RPC client of `/mcp` (one POST per call, no session); `http.ts` sends every request (timeout, no redirects) and holds the REST client of `user set-password`; `session.ts` does the browser-like sign-in of `kanop login --username`; `catalogue.ts` caches the tool list and project keys; `config.ts` reads and writes profiles; `output.ts` and `terminal.ts` render results and escape server text. Everything the CLI takes from its environment goes through `runtime.ts`, so tests replace it with fakes from `test/fixtures.ts`.

The unit tests read the server's tool names from `backend/src/test/resources/mcp-tools.json`, which the backend suite checks against the real `tools/list`. After adding, renaming or removing an MCP tool, regenerate it in `backend/` with `mvn test -Dcucumber.filter.tags=@mcp-catalogue -Dkanop.mcp.catalogue.update=true`.

`test/integration.test.ts` runs against a real server when `KANOP_CLI_IT_URL` and `KANOP_CLI_IT_TOKEN` are set, and is skipped otherwise; its account scenarios also need `KANOP_CLI_IT_ADMIN_USERNAME`, `KANOP_CLI_IT_ADMIN_PASSWORD` and `KANOP_CLI_IT_NEW_USER` (an account without password). The Playwright spec `frontend/e2e/cli.spec.ts` sets all of them against the e2e server when `cli/node_modules` exists.

The version in `package.json` must match the root `pom.xml`: `scripts/release-build.sh` stops otherwise. Change it with `npm version <version> --no-git-tag-version`.
