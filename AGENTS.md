# Video tools

This repo is public and other projects install it from `main`.

- Everything must run on Windows and macOS. Use `pathlib`, pass `encoding="utf-8"`, don't write `/tmp` or `C:\` paths, don't depend on make or bash, and call programs through `shutil.which`. Pick encoders at run time (`media.encoder()`).
- Credentials go only in `.env` files, which Git ignores: the main `.env` for keys shared by every tenant, `tenants/<slug>/.env` for a tenant's own. Never print, log or commit them. New keys get an empty line in `.env.example`.
- Ask the user to sign in as rarely as possible: look in `.env` first, reuse saved tokens and refresh them silently.
- `tenants/` is private and ignored here. It has its own private repo. Client names, scenarios, voice IDs, recordings and brand assets stay there or in the client's repo, never in this one or its commit messages.
- Keep the import contracts used by project video commands: they add `PIPELINE_PATH` to their package path. New features go in `src/video_tools/`, not `pipeline/`, and heavy dependencies go in an optional extra.
- Voice synthesis costs money. Look at the slides and the script first; builds reuse cached narration.
- Never overwrite a source recording. Nothing here publishes; that's social-tools, with the owner's approval.
- Use synthetic episodes and media in tests.

- A look in `remotion/src/looks/` is a reusable kit with no names, handles or episode text. Those come from `tenant.yaml` and the episode. When you change a look, compare stills of an episode that uses it before and after.
- Run `short stills` before a render. It takes seconds.

Checks: `uv run pytest`, `uv run ruff check src tests blender`, `uv run ruff format --check src tests blender`, and `npx tsc --noEmit` in `remotion/`
