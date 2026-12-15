# Security policy

## Reporting a vulnerability

Report vulnerabilities privately, through GitHub private vulnerability reporting: on
[hagnox/kanop](https://github.com/hagnox/kanop), open the **Security** tab and select **Report a vulnerability**,
or go straight to [the report form](https://github.com/hagnox/kanop/security/advisories/new). Only you and the
maintainers see the report.

Do not report a vulnerability in a public issue, a pull request or a discussion: that discloses it before a fix
is available.

Include what you can of the following:

- the Kanop version, from the image tag or the archive name;
- the affected part: REST API, MCP server, web interface, sign-in, CLI, Docker image;
- the steps to reproduce, with the requests or a proof of concept, and the role of the account used;
- what an attacker can do with it, and under which conditions;
- any fix or mitigation you have in mind.

Test only against an instance you run yourself, with data you own. Do not access or change other people's data.

## Supported versions

Security fixes go into the latest release. Upgrade to it before reporting, and check whether the problem is still
there.

| Version | Supported |
| --- | --- |
| Latest release | Yes |
| Older releases | No |

## What happens next

Kanop is maintained by a small team, so we cannot promise fixed response times. We aim to acknowledge a report
within a week and to tell you whether we confirm it. While we work on a fix, we keep you informed in the advisory.
Once the fix is released, we publish the advisory and credit you, unless you prefer to stay anonymous. Please keep the
vulnerability private until then.
