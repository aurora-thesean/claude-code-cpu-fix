# claude-code-cpu-fix

Fixes `zsh: illegal hardware instruction` crashes when running
`@anthropic-ai/claude-code` (npm-installed) on older x86-64 CPUs without AVX.

## Which crash does this fix?

There are two separate AVX crash paths in claude-code. This tool fixes **Path B**.

### Path A — Bun runtime requires AVX (NOT fixed by this tool)

The bundled `claude` binary (claude-code ≥ 2.1.113) contains AVX instructions in
the Bun runtime itself. The process crashes before any JavaScript runs. Affected:
nearly all CPUs without AVX.

**Version ceiling:** Binary-search testing on 2026-08-17 confirmed that
**2.1.112 is the last version with a `cli.js` Node.js entry point**. Version
2.1.113 switched entirely to a Bun SEA (Single Executable Application) with no
Node.js fallback path. The `cli-wrapper.cjs` in 2.1.113+ still exists but only
dispatches to the Bun ELF — it does not run the code via Node.js.

**Workaround for 2.1.112 and earlier:** Install the specific version locally:
```sh
npm install --prefix ~/.local/share/claude-avx-safe @anthropic-ai/claude-code@2.1.112
# Then run via node:
node ~/.local/share/claude-avx-safe/node_modules/@anthropic-ai/claude-code/cli.js
```
Also delete sharp .node files from that install (Path B fix, see below).

**SEA surgery is blocked:** Versions 2.1.113+ use an internal Anthropic Bun build
(v1.4.0) not available in public Bun releases — a baseline x86 Bun binary cannot
be substituted.

**Remote control (observed once):** The `/remote-control` (bridge) feature requires a
server-side version check ≥ 2.1.139. The configuration below is the one used in the single observed run:
1. Replace all occurrences of `"2.1.112"` with `"2.1.139"` in cli.js
2. Remove the `tengu_ccr_bridge` GrowthBook feature flag check from `isBridgeEnabled()`
   and `isBridgeEnabledBlocking()` (the account may be server-side enabled but the
   local GrowthBook cache does not populate on headless/pinned installs)

On aurora (Athlon 2850e, 2026-12-22), with both patches applied, `claude remote-control`
run from a trusted workspace printed "Connected" and a claude.ai/code session URL.
The run was stopped by a 45-second timeout (exit 124). This is one observation on one
host, not a repeated test. From an untrusted directory the same command failed once
with "Workspace not trusted".

Tracked upstream:
[#24456](https://github.com/anthropics/claude-code/issues/24456),
[#21018](https://github.com/anthropics/claude-code/issues/21018).

### Path B — `@img/sharp-linux-x64.node` requires AVX2 (fixed by this tool)

`claude-code` lists `@img/sharp-linux-x64` as an optional dependency. That native
addon is compiled with AVX2 instructions. On CPUs that only support SSE2
(AMD Athlon, early Intel Core 2, anything pre-2011), loading
`sharp-linux-x64.node` fires a SIGILL and kills the process instantly — before
Node.js can catch the error.

Sharp is only used for image processing features. Claude Code works completely
without it. The crash is silent and confusing.

## Affected hardware

Any x86-64 CPU without AVX support. Check yours:

```sh
grep -o 'avx\|sse4\|ssse3\|sse3' /proc/cpuinfo | sort -u
# No output = you are affected
```

Common affected CPUs: AMD Athlon 64/X2/2xxx series, Intel Core 2 Duo/Quad,
Intel Atom (pre-2013), any CPU from before ~2011.

## The fix

```sh
npx claude-code-cpu-fix
```

Or manually:

```sh
find ~/node_modules -path '*/@img/sharp-linux-x64/*.node' -delete
find ~/node_modules -path '*/@img/sharp-linuxmusl-x64/*.node' -delete
find ~/.local/lib -path '*/@img/sharp*/*.node' -delete 2>/dev/null
```

## Why not just a PR?

This package exists for immediate relief. The correct upstream fix is for
`@anthropic-ai/claude-code` to check CPU capabilities before loading
AVX-dependent native modules, or to properly fall back to the `@img/sharp-wasm32`
path when native loading fails. The issue is actively tracked upstream:

- [#24456](https://github.com/anthropics/claude-code/issues/24456) — Illegal instruction on CPU without AVX support (Linux)
- [#21018](https://github.com/anthropics/claude-code/issues/21018) — SIGILL on CPU without AVX2
- [#14953](https://github.com/anthropics/claude-code/issues/14953) — Sharp/libvips crashes on CPUs without AVX (AMD Phenom II)

The technical root cause: `@img/sharp-linux-x64/sharp.node` uses AVX2 in its
initialization code. Node.js `require()` cannot catch `SIGILL` — the signal
kills the process before any JavaScript error handler runs. The only reliable fix
for pre-AVX hardware is to ensure the AVX-compiled `.node` file is never present
on disk at a path Node's module resolver would find.

An additional issue: even when the `.node` loads without SIGILL (e.g., on
x86-64-v1+ CPUs that have SSE4 but no AVX), claude-code's `_isUsingX64V2()` check
correctly rejects the binary but then fails to fall through to the `@img/sharp-wasm32`
fallback due to a loop-break logic bug. This tool fixes the simpler pre-AVX case
by removing the file entirely.

## This package

- Detects whether your CPU supports AVX
- If not, removes the offending `.node` files from all known claude-code install locations
- Prints a clear summary of what was removed
- Is idempotent — safe to run multiple times
- Does nothing on AVX-capable CPUs

## Usage

```sh
# One-shot fix
npx claude-code-cpu-fix

# Check only (no changes)
npx claude-code-cpu-fix --check

# Verbose
npx claude-code-cpu-fix --verbose
```

## How it works

Node.js cannot catch `SIGILL` from a `require()` call — the signal kills
the process before any JavaScript error handler runs. The only reliable fix
for pre-AVX hardware is to ensure the AVX-compiled `.node` file is never
present on disk at a path Node's module resolver would find.

Claude Code's sharp integration is already wrapped in `try/catch` for
`MODULE_NOT_FOUND` — once the `.node` file is absent, the catch fires
correctly and sharp is disabled gracefully.

## License

MIT
