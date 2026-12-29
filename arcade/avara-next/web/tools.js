// The level tools' checks, loaded from tools.wasm (crates/tools-wasm): the harness's
// `check` and bot `match`, run on a level in a browser or in Node. Both block while they
// run (a check plays a few minutes of bot matches in a few seconds): call them from a
// Worker in a page.
//
// A tools.wasm built for another version of this file is refused on load with OUT_OF_DATE.
// If a check ever panics, that call throws an error saying what the tools said, and the
// next call runs on a fresh instance (a panic aborts midway and spends the old one).

/** The layout of tools.wasm's exports this file reads (crates/tools-wasm `ABI`). */
export const ABI = 1;
export const OUT_OF_DATE = "the game files are out of date: reload";

/** An exception out of WebAssembly code: a trap, or the stack running out. */
const trapped = (e) => e instanceof WebAssembly.RuntimeError || e instanceof RangeError || e?.name === "InternalError";

/**
 * Loads tools.wasm: bytes, a URL (default next to this file), or a compiled
 * WebAssembly.Module (a Cloudflare Worker imports it so: it may not compile code itself).
 */
export async function loadTools(source) {
  let module;
  if (typeof WebAssembly.Module === "function" && source instanceof WebAssembly.Module) module = source;
  else {
    const bytes = source instanceof ArrayBuffer || ArrayBuffer.isView(source)
      ? source
      : await (await fetch(source ?? new URL("./tools.wasm", import.meta.url))).arrayBuffer();
    module = await WebAssembly.compile(bytes);
  }
  const fresh = () => {
    let x;
    try {
      x = new WebAssembly.Instance(module, {}).exports;
    } catch (e) {
      if (e instanceof WebAssembly.LinkError) throw new Error(OUT_OF_DATE, { cause: e });
      throw e;
    }
    const abi = typeof x.an_abi === "function" ? x.an_abi() : 0;
    if (abi !== ABI) throw Object.assign(new Error(OUT_OF_DATE), { abi: { wasm: abi, js: ABI } });
    return x;
  };
  let x = fresh();
  const enc = new TextEncoder(), dec = new TextDecoder();
  const read = (ptr, len) => dec.decode(new Uint8Array(x.memory.buffer, ptr, len));
  // Runs fn on the instance; a trap (a panic, the stack running out) spends it.
  const run = (fn) => {
    x ??= fresh();
    try { return fn(); } catch (e) {
      if (!trapped(e)) throw e;
      let said = "";
      try { said = read(x.an_panic(), x.an_panic_len()); } catch {}
      x = null;
      throw Object.assign(new Error(`the level tools stopped: ${said || e?.message || e}`, { cause: e }), { panic: said });
    }
  };
  const put = (text) => {
    const b = enc.encode(text);
    const p = x.an_alloc(b.length);
    new Uint8Array(x.memory.buffer, p, b.length).set(b);
    return [p, b.length];
  };
  const withText = (texts, fn) => {
    const bufs = texts.map(put);
    // Not after a trap: the spent instance is dropped whole.
    const r = fn(...bufs.flat());
    for (const [p, n] of bufs) x.an_free(p, n);
    return r;
  };
  return {
    /**
     * `avara-harness check --json`: { ok, errors, warnings, notes, items, stats }
     * (items: each message with the `object`/`objects`/`solids` indices it names; stats:
     * the playtest in numbers). Defaults as the harness's: 120 s, 3 seeds, 6 bots.
     */
    check(levelJson, { seconds = 120, seeds = 3, bots = 6 } = {}) {
      return run(() => {
        const n = withText([levelJson], (p, len) => x.an_check(p, len, seconds, seeds, bots));
        return JSON.parse(read(x.an_result(), n));
      });
    },
    /**
     * `avara-harness match`: the match log as text. opts: bots, team, teams, skill (0-3),
     * personas, hulls ("light,heavy"), rounds, seconds, seed, log, quiet.
     */
    playtest(levelJson, opts = {}) {
      return run(() => {
        const n = withText([levelJson, JSON.stringify(opts)], (p, len, q, qlen) => x.an_playtest(p, len, q, qlen));
        if (n < 0) throw new Error(read(x.an_error(), x.an_error_len()));
        return read(x.an_result(), n);
      });
    },
  };
}
