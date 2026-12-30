# Reporting a problem

If the repository offers **Security → Report a vulnerability**, use that private channel. Otherwise ask the maintainer for a private contact method without posting the details publicly. Share a version, operating system, affected feature and a minimal example using invented data.

Leave out credentials, real channel identifiers, analytics, thumbnails, OAuth callback addresses, environment dumps and private folders. If a credential was exposed, revoke it with the provider and replace it before sharing a sanitized report.

## Operating the desktop app

- Run it on a trusted machine with a private OS account. Keep the loopback dashboard on your own device. Do not expose it through a proxy, tunnel, port forwarding or a shared host.
- Keep the data directory outside the checkout. Use separate directories for unrelated installations. Check where exports and backups are saved.
- Only install optional programs and models from trusted sources. Review the content and destination before enabling an online operation.
- Use your own API projects. Never embed credentials in a fork, issue or screenshot.
- Test changes in a temporary profile with synthetic data. Review the exact files and Git history to be shared before release.

The current maintenance target is the 2.7 desktop line. There is no guaranteed response time or independent security certification.
