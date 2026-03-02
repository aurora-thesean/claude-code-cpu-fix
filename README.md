# claude-code-cpu-fix

Fixes `zsh: illegal hardware instruction` crashes when running
`@anthropic-ai/claude-code` on older x86-64 CPUs (pre-SSE3/AVX).

## The problem

`claude-code` bundles `@img/sharp-linux-x64` as an optional dependency.
Sharp is compiled with AVX2 instructions. On CPUs that only support SSE2
(AMD Athlon, early Intel Core 2, anything pre-2011), loading
`sharp-linux-x64.node` fires a SIGILL and kills the process instantly —
before Node.js can catch the error.

Sharp is only used for image processing features. Claude Code works
completely without it. The crash is silent and confusing.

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
`@anthropic-ai/claude-code` to detect CPU capabilities before loading
AVX-dependent native modules. That PR is tracked at:
[LINK-TO-PR-ONCE-FILED]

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
