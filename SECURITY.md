# Security Policy

## Supported versions

Only the current `main` branch and the live deployment at
`https://stlaccess.com/` are supported.

## Reporting a vulnerability

Please report security issues privately through GitHub's private
vulnerability reporting:

https://github.com/kitsorix-official/stlaccess/security/advisories/new

Do not open a public issue for a vulnerability.

Please include:

- a short description of the issue;
- the affected URL, file, or workflow;
- steps to reproduce;
- the impact you believe it has.

You can expect an initial response within 7 days. This is a small,
independently maintained project, so timelines are best-effort.

## Scope

In scope:

- the static site in `public/`;
- response headers in `public/_headers` and redirects in `public/_redirects`;
- build and automation scripts in `scripts/`;
- GitHub Actions workflows in `.github/workflows/`;
- accidental secrets or sensitive data in the repository or build output.

Out of scope:

- denial-of-service or volumetric attacks against Cloudflare or the live site;
- social engineering;
- issues in third-party services (Cloudflare, GitHub, Google Apps Script);
- reports that require already-compromised credentials or physical access.

## Safe harbour

Good-faith security research that avoids privacy violations, data
destruction, and service disruption is welcome. Do not access, modify, or
exfiltrate data that is not yours.

## Secrets

The repository should never contain credentials, private keys, or tokens.
The IndexNow key is a public verification value by design. The observatory
site key is also public by design and is only a spam gate for the collector.
