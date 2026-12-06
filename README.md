# DocValueGuard

**Make documented values testable.** A small, dependency-free GitHub Action and
CLI that catches stale configuration values before they reach your README.

![License MIT](https://img.shields.io/badge/license-MIT-8267e9)
![Node 20+](https://img.shields.io/badge/Node-20%2B-339933)
![Runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-0-8267e9)

## The problem

Your README says the default retry count is 3. Someone changes the configuration
to 5, but the documentation remains unchanged. Tests pass and readers get an
incorrect value. DocValueGuard turns the actual inline code value in Markdown
into a deterministic assertion, rather than keeping a separate copy of it.

## Quick start

Add a small HTML comment immediately after a JSON scalar written as an inline
code span. For example, the following is a Markdown source fragment:

```markdown
Retries: `3` <!-- docvalue: {"file":"examples/config.json","pointer":"/limits/retries"} -->
```

The comment is invisible when Markdown renders; readers just see **Retries:**
`3`. The source in `examples/config.json` contains:

```json
{"limits":{"retries":3}}
```

If the source changes to 5, the next scan fails. It never edits your documents
or prints either value.

## Run locally

Requires Node.js 20 or later. No package installation is needed.

```bash
node src/cli.js .
node src/cli.js . --format json
npm test
```

## GitHub Actions

Create a workflow in your own repository:

```yaml
name: Documentation checks
on: [push, pull_request]
permissions:
  contents: read
jobs:
  docs:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - uses: skysheri/DocValueGuard@main
        with:
          root: .
```

For production usage, pin the action to a reviewed commit SHA. Findings are
emitted as GitHub annotations pointing to the Markdown lines. The action needs
only read access; it does not publish comments or use credentials.

## Supported assertions

- JSON scalar values: numbers, booleans, null, and JSON-quoted strings.
- RFC 6901-style JSON Pointers, including array indices and escaped keys.
- Workspace-relative JSON file paths, relative to the scan root.
- One annotation per line, at the end of the line, immediately following its
  code span. Fenced and indented code examples are ignored.
- Plain text, JSON, or GitHub Actions annotation output.
- Exit status 0 for pass, 1 for findings, 2 for invalid input or scan failure.

Try the included example with `node src/cli.js .` from this repository.

## Privacy and limits

DocValueGuard runs locally or in your own CI runner. The runtime has no network
requests, telemetry, analytics, credentials, or third-party dependencies.
Reports include Markdown-relative paths and line/column locations, but never
print the JSON values, marker bodies, or absolute filesystem paths. As with
any CI tool, consider whether repository-relative filenames are sensitive.

It skips hidden and common generated directories and rejects source paths
containing traversal, symlinks, absolute paths, or non-JSON extensions.
Files are limited to 1 MiB and must contain valid UTF-8. It is not a sandbox
against a concurrently malicious local process. Annotate only non-sensitive,
public configuration. Unannotated prose is not checked. This deliberately
small grammar is not a full Markdown parser.

## Related tools

[docs-drift](https://github.com/NickitaChe/docs-drift) checks command flags,
environment variables and config keys. DocValueGuard's focus is narrower:
explicit, typed, inline documentation values checked against JSON pointers,
with no source values emitted in diagnostics.

## Development

```bash
npm test
npm run check
```

Examples are entirely fictional. The project is licensed under MIT.

## Screenshot and demo

![DocValueGuard in action](docs/screenshot.png)

[Watch the short demo (MP4)](docs/demo.mp4). The recording uses synthetic example data.
