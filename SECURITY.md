# Security Policy

## Supported Versions

This repository hosts the **IriX-web** frontend dashboard. Security fixes are
applied to the latest `main` branch and to the most recent tagged release.

| Version | Supported          |
| ------- | ------------------ |
| `main`  | :white_check_mark: |
| Latest tagged release (`v*`) | :white_check_mark: |
| Older releases | :x: |

> The companion backend daemon **IriX-Node** lives in a separate repository and
> follows its own release cadence. Please report vulnerabilities affecting the
> daemon against that repository.

## Reporting a Vulnerability

If you discover a security vulnerability in IriX-web, **please do not open a
public issue or pull request**. Public disclosure before a fix is available
puts users at risk.

Instead, report it privately using one of the following channels:

- **GitHub Private Vulnerability Reporting** (preferred):
  open a private security advisory at
  https://github.com/MCFSO/IriX-web/security/advisories/new
- **Email** (until a dedicated address is published): open a private advisory
  as above; maintainers will reply with a secure contact for sharing sensitive
  material. Replace this line with a `security@…` address once one is set up.

Please include:

1. A description of the vulnerability and its impact.
2. Steps to reproduce, or a proof-of-concept.
3. The affected version(s) / commit(s).
4. Any suggested mitigation, if known.

## What to Expect

- **Acknowledgement** within **3 business days** of a complete report.
- **Triage and severity assessment** within **7 days**.
- **Coordinated disclosure**: we aim to ship a fix and publish an advisory
  within **90 days** of triage, or on an agreed timeline for critical issues.
- We will credit the reporter (unless anonymity is requested) in the advisory.

## Scope

In scope:

- Authentication, session, and authorization flows in the web UI.
- API client communication between IriX-web and IriX-Node.
- XSS, CSRF, injection, and other client-side vulnerabilities.
- Sensitive data handling and secrets exposure in the frontend.

Out of scope:

- Issues in the **IriX-Node** backend daemon (report there separately).
- Theoretical issues without a realistic attack vector.
- Denial of service via resource exhaustion on self-hosted deployments.
- Vulnerabilities in third-party dependencies — please file an upstream report
  and, if possible, open a PR to bump the affected package.

## Supported Build & Runtime

IriX-web targets modern evergreen browsers and is built with Vite. Keep
dependencies up to date; CI runs `oxlint` and a production build on every
change. Supply-chain integrity is enforced via `package-lock.json` — do not
edit it by hand.

Thank you for helping keep IriX safe for everyone.
