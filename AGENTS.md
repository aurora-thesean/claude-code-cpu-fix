# AGENTS.md — claude-code-cpu-fix
# Warrant for ~/_ /claude-code-cpu-fix/
# Per BIAFRAL doctrine: path is first layer of meaning, warrant is second.

## What this package is

A single-purpose npm tool that removes AVX2-compiled `@img/sharp-linux-x64` native
modules from `@anthropic-ai/claude-code` installations on pre-AVX x86-64 hardware,
preventing `SIGILL` (illegal hardware instruction) crashes.

## Ownership

Authored by: Aurora Thesean <git@aurora.wordgarden.dev>
Machine: aurora.wordgarden.dev (AMD Athlon 2850e — affected hardware, dogfooded)
GitHub org: aurora-thesean

## Agent instructions for this directory

- This is a **pure utility package**. Do not add features beyond the stated purpose.
- Do not add runtime dependencies.
- The fix script must remain SSE2-safe (no native addons, pure Node.js only).
- Before modifying `bin/claude-code-cpu-fix.js`, verify it still passes:
  `node bin/claude-code-cpu-fix.js --check` on the local machine.
- Version bump when: fix logic changes, new search paths added, or CLI flags added.
- Do not publish to npm without explicit human operator confirmation.

## Scope boundaries

This tool only removes files. It does not:
- Modify package.json of any installed package
- Patch or recompile native modules
- Install alternative modules
- Make network requests

## Upstream relationship

This is a workaround. The real fix is in `@anthropic-ai/claude-code`.
Track upstream issues: #24456, #21018. When upstream ships a fix, this package
can be soft-deprecated with a note pointing to the fixed claude-code version.
