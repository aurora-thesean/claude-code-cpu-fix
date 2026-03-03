# claude-code-cpu-fix

Fixes `zsh: illegal hardware instruction` crashes when running
`@anthropic-ai/claude-code` (npm-installed) on older x86-64 CPUs without AVX.

## Which crash does this fix?

There are two separate AVX crash paths in claude-code. This tool fixes **Path B**.

### Path A — Bun runtime requires AVX (NOT fixed by this tool)

The bundled `claude` binary (claude-code ≥ 2.1.37, Bun ≥ 1.3.6) contains AVX
instructions in the Bun runtime itself. The process crashes before any JavaScript
runs. Affected: nearly all CPUs without AVX.

**Workaround**: Use the npm-installed version instead of the bundled binary, i.e.,
```sh
node ~/node_modules/@anthropic-ai/claude-code/cli.js
```
or install claude-code locally (not globally) and invoke via node. Tracked upstream:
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
