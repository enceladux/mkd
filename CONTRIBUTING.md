# Contributing

Thanks for helping improve MarkItDown Studio.

## Before you start

- Search existing issues before opening a new one.
- Use the bug or feature template and include only non-sensitive sample files.
- For a larger change, open an issue first so the approach can be discussed.

## Local setup

Follow the development setup in the [README](README.md#development). Create a focused branch from `main` and keep unrelated changes separate.

## Quality checks

Run these commands before opening a pull request:

```bash
pnpm lint
pnpm test
```

If you change the Python API, also confirm it starts successfully:

```bash
.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8788
```

## Pull requests

- Explain what changed and why.
- Add or update tests for behavior changes.
- Include screenshots for visible UI changes.
- Keep the local-only privacy and security model intact.
- Do not commit generated directories, virtual environments, secrets, or uploaded documents.

By contributing, you agree that your contribution is licensed under the project's MIT License.
