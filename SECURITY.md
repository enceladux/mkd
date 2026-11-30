# Security

## Supported version

Security fixes are applied to the latest commit on `main`.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting feature rather than opening a public issue. Include reproduction steps, impact, and the affected version when possible.

## Local security model

MarkItDown Studio binds its UI and API to loopback addresses by default. Uploads are processed in memory and are not intentionally retained. Public URL conversion rejects credentials, non-HTTP schemes, non-public network addresses, and unsafe redirect targets, and enforces time, redirect, and size limits.

Do not expose the local API directly to the internet. Review any change to the bind addresses, CORS origins, URL downloader, converters, or upload limits as security-sensitive.

