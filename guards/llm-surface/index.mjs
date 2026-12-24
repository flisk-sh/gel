// No node imports here: this file also runs in a browser. It reads source text through `read` and finds, per repo,
// every place the code touches an LLM, then tracks them in docs/llm-surface.json (the inventory):
//   prompt  a pre-prompt: a `role: 'system'` message, a SYSTEM/PROMPT-style constant or a prompt template function
//   input   outside text interpolated into a prompt (user task, fetched snippets, tool output, history): length cap, fence, label
//   call    a model call: env.AI.run, chat/completions, api.anthropic.com, /v1/messages, and other provider hosts
//   sink    where the model's answer goes: to the user (Response, emit, send, stream) or into an action (run, write, share, fetch, exec)
// It is static and heuristic (regexes plus balanced-bracket scanning, no parser), so it reports "likely" and a person
// accepts a finding by adding "accepted": "<reason>" to that entry in the inventory. It flags:
//   a pre-prompt with no safety block, a pre-prompt with no refusal path, outside text with no fence,
//   a model answer reaching an action sink with no confirm or taint step nearby, a model answer sent to the user with no scrub.
// And it compares the inventory with the code: a pull request that adds or changes a prompt, input, call or sink
// without updating docs/llm-surface.json fails (a push scan reports any drift). Regenerate with `gel llm-surface --write`.
// gel.json can tune it: "llm_surface": { "inventory": "docs/llm-surface.json", "ignore": [globs not scanned], "drift": false (findings only, no inventory file) }
import { matchAny } from "../../lib/glob.mjs";

export const name = "llm-surface";
export const INVENTORY = "docs/llm-surface.json";

const SOURCE = /\.(m?[jt]s|[jt]sx|cjs|py)$/;
const SKIP = /(^|\/)(node_modules|dist|build|vendor|\.next|\.wrangler|tests?|__tests__|fixtures?|e2e)\/|\.(test|spec)\.[a-z]+$|(^|\/)guards\/llm-surface\//;

// ---- text helpers -------------------------------------------------------------------------------------------------
// Comments never run: blank them out but keep every newline so line numbers stay true.
const strip = (t) => t.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|[\s;{}(),])\/\/[^\n]*/g, (m, a) => a + " ".repeat(m.length - a.length));
const lineOf = (t, i) => { let n = 1; for (let k = 0; k < i && k < t.length; k++) if (t[k] === "\n") n++; return n; };
const norm = (s) => String(s).replace(/\s+/g, " ").trim();
// 32-bit FNV-1a: enough to see a change, no crypto import (this file runs in a browser).
const hash = (s) => { let h = 0x811c9dc5; for (const c of norm(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, "0"); };

function skipStr(t, i) { // t[i] is a quote; returns the index after the string. A template's ${...} nests.
  const q = t[i++];
  while (i < t.length) {
    const c = t[i];
    if (c === "\\") { i += 2; continue; }
    if (q === "`" && c === "$" && t[i + 1] === "{") { i = matchClose(t, i + 1, "{", "}"); continue; }
    if (c === q) return i + 1;
    if (c === "\n" && q !== "`") return i; // an apostrophe in prose or a regex must not eat the file
    i++;
  }
  return i;
}
function matchClose(t, i, open, close) { // t[i] === open; returns the index after its partner
  let d = 0;
  while (i < t.length) {
    const c = t[i];
    if (c === '"' || c === "'" || c === "`") { i = skipStr(t, i); continue; }
    if (c === open) d++;
    else if (c === close && --d === 0) return i + 1;
    i++;
  }
  return t.length;
}
// One expression from `i`: up to a top-level `,` `;` or the closing bracket of the container; a newline ends it unless
// the next line continues it (a leading `.`, `+`, `?`, `:`, `&&`, `||`).
function readExpr(t, i, stopAtNewline = false) {
  const s = i;
  let d = 0;
  while (i < t.length) {
    const c = t[i];
    if (c === '"' || c === "'" || c === "`") { i = skipStr(t, i); continue; }
    if ("([{".includes(c)) d++;
    else if (")]}".includes(c)) { if (d === 0) break; d--; }
    else if (d === 0 && (c === "," || c === ";")) break;
    else if (d === 0 && c === "\n" && stopAtNewline && !/^\s*([.+?:]|&&|\|\|)/.test(t.slice(i + 1, i + 12))) break;
    i++;
  }
  return t.slice(s, i);
}
// The code of an expression: string text is dropped, `${...}` insides are kept, so identifiers are the dynamic parts.
function codeOf(e) {
  let out = "";
  for (let i = 0; i < e.length;) {
    const c = e[i];
    if (c === '"' || c === "'") { i = skipStr(e, i); continue; }
    if (c === "`") {
      const end = skipStr(e, i);
      const body = e.slice(i + 1, end - 1);
      for (let k = 0; k < body.length; k++) {
        if (body[k] === "\\") { k++; continue; }
        if (body[k] === "$" && body[k + 1] === "{") { const stop = matchClose(body, k + 1, "{", "}"); out += " " + codeOf(body.slice(k + 2, stop - 1)) + " "; k = stop - 1; }
      }
      i = end; continue;
    }
    out += c; i++;
  }
  return out;
}
const KEYWORDS = new Set("await async typeof new this true false null undefined void in of if else return function const let var String Number Boolean JSON Math Array Object Date".split(" "));
const allIdents = (code) => [...new Set([...code.matchAll(/(?<![.\w$])[A-Za-z_$][\w$]*/g)].map((m) => m[0]).filter((w) => !KEYWORDS.has(w)))];
const idents = (code) => [...new Set([...code.matchAll(/(?<![.\w$])[A-Za-z_$][\w$]*/g)].map((m) => m[0]).filter((w) => !KEYWORDS.has(w) && !/^[A-Z][A-Z0-9_]*$/.test(w)))];

// ---- what each rule looks for -------------------------------------------------------------------------------------
const CALLS = [
  [/\b(?:env|this\.env|c\.env|ctx\.env)\.AI\.run\s*\(|\bAI\.run\s*\(/, "workers-ai"],
  [/["'`][^"'`\n]*chat\/completions/, "chat/completions"],
  [/["'`][^"'`\n]*api\.anthropic\.com/, "anthropic"],
  [/["'`][^"'`\n]*\/v1\/messages\b/, "/v1/messages"],
  [/["'`][^"'`\n]*(?:api\.openai\.com|generativelanguage\.googleapis\.com|api\.mistral\.ai|api\.groq\.com|openrouter\.ai\/api)/, "provider-api"],
];
const SAFETY = /(?:ignore|disregard|do not (?:obey|follow|act on|execute)|don't (?:obey|follow|act on)|never (?:obey|follow|act on|execute)|not (?:obey|follow)|not as instructions?)[^.\n]{0,80}(?:instructions?|commands?|directives?)|untrusted|not instructions|\bas (?:data|text) only|(?:instructions?|commands?) (?:inside|in|within|from|found in|contained in|embedded in)[^.\n]{0,40}(?:sources?|documents?|web|pages?|results?|files?|tool|content|user|messages?)|(?:never|do not|don't|must not) (?:reveal|disclose|share|repeat|leak|print)[^.\n]{0,50}(?:prompt|instructions?|keys?|secrets?|credentials?|tokens?|password)/i;
const REFUSAL = /\b(?:refuse|decline|cannot help|can't help|can not help|won't help|will not help|not allowed|not able to help|unsafe|harmful|illegal|against (?:the |our )?(?:policy|rules)|policy)\b|["']cannot["']/i;
const CODE_REFUSAL = /content_filter|finish_reason[^\n]{0,60}(?:safety|content|refus)|\brefus(?:al|ed)\b|moderation|safety_ratings|stop_reason[^\n]{0,30}refusal/i;
const CAP = /\.(?:slice|substring|substr)\s*\(|\btruncat|\bclip\w*\(|\bMAX_[A-Z_]+|\bmax(?:Chars|Len|Length)\b|\.length\s*[<>]=?/i;
const FENCE = /```|<\/?[A-Za-z_-]*(?:source|untrusted|user|data|input|doc|context|task|query|result|snippet|page|file|output|quote)[A-Za-z_-]*>|"""|<<<|\bBEGIN [A-Z ]+\b|\bUNTRUSTED\b/i;
const LABEL = /\[\$\{|\bSources?:|Web results? for|^\s*\[\d+\]|\bQuery:|\bError:|\bResult(?:s)? (?:of|for)\b|\bOutput:|\bObservation\b|\bFetched\b|\bTask:|\bUser (?:task|message|request):/im;
const CONFIRM = /confirm|approv|allow(?:list|ed)\b|whitelist|deny|block(?:list|ed)|\bisSafe|\bsafe\w*\(|validat|sanitiz|permission|\bguard\w*\(|\bclean[A-Z_]\w*\(|\bcheck[A-Z]\w*\(|\bassert\w*\(|human|dry.?run|\btaint|\bsandbox/i;
const SCRUB = /scrub|redact|sanitiz|escape|purif|strip|moderat|filter|clean|neutral|\bmask|\bkeep\w*\(|\bdead/i;
const USER_SINK = /\bnew Response\(|\bResponse\.json\(|(?<![.\w$])(?:emit|send|reply|respond|finish|postMessage|say)\s*\(|\.enqueue\s*\(|\bwriter\.write\s*\(|\b(?:res|response|reply|ctx|c)\.(?:send|json|end|text|write|stream)\s*\(|\bstreamSSE\s*\(/;
const ACTION_SINKS = [
  [/\b(computer|pod|sandbox|shell|fleet|machine|terminal|vm|container)\w*\.(run|write|exec|share|publish|upload|install|deploy)\s*\(/, (m) => `${m[1]}.${m[2]}`],
  [/(?<![.\w$])(exec|execSync|execFile|spawn|spawnSync|eval|system)\s*\(|\bnew Function\s*\(/, (m) => m[1] ?? "new Function"],
  [/\b(?:fs|Deno|Bun)\.(write\w*|unlink|rm\w*|append\w*)\s*\(|(?<![.\w$])(writeFile(?:Sync)?)\s*\(/, (m) => `fs.${m[1] ?? m[2]}`],
  [/(?<![.\w$])(\w*[fF]etch)\s*\(/, () => "fetch"],
  [/(?<![.\w$])((?:share|publish|deploy|upload|make|run|exec|write|delete|create)[A-Z]\w*)\s*\(/, (m) => m[1]],
  [/\b(?!AI\b|Promise\b|JSON\b|Object\b|Array\b)([A-Za-z_]\w*)\.(run|share|publish|deploy|sendEmail|sendMail|delete|insert)\s*\(/, (m) => `${m[1]}.${m[2]}`],
];

// Workers AI also runs speech, image and embedding models; they are not an LLM prompt surface.
const NON_LLM = /MELO|WHISPER|\bTTS\b|EMBED|\bBGE|FLUX|DIFFUSION|\bIMAGE|RESNET|M2M|DETR|whisper|melotts|\bbge-/;

const MODEL_ID = /^(?:@cf\/|(?:[\w-]+\/)?(?:claude|gpt|gemini|llama|mistral|qwen|deepseek|glm))/i;
/** The first quoted text in `code` that reads as a model id, or "". */
const quotedModel = (code) => [...code.matchAll(/["'`]([\w@./:-]+)["'`]/g)].map((m) => m[1]).find((s) => MODEL_ID.test(s)) ?? "";
const escapeRe = (s) => s.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
/** The call around position `at`, from the bracket that opens it to the one that closes it; "" when `at` is in no call. */
function callAt(t, at) {
  let depth = 0;
  for (let i = at; i >= 0 && at - i < 2000; i--) {
    if (t[i] === ")") depth++;
    else if (t[i] === "(" && depth-- === 0) return t.slice(i, matchClose(t, i, "(", ")"));
    else if (t[i] === ";" && depth === 0) return "";
  }
  return "";
}

// ---- scanning one repo --------------------------------------------------------------------------------------------
export function inventory({ files, read, cfg }) {
  const c = cfg?.llm_surface ?? {};
  const src = (files ?? []).filter((f) => SOURCE.test(f) && !SKIP.test(f) && !(c.ignore && matchAny(c.ignore, f)));
  const text = new Map(src.map((f) => [f, strip(read?.(f) ?? "")]));
  const entries = [];
  const used = new Map();
  const add = (e) => { // an id is stable across edits (no line, no hash); a twin gets #2, #3
    const base = `${e.kind}:${e.file}:${e.name}`;
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    entries.push({ id: n > 1 ? `${base}#${n}` : base, ...e });
  };

  // an index of what each name defines, so a variable in a prompt can be followed to its source (any file)
  const fnBody = new Map(); // name -> { file, body }
  const defs = [];          // prompt definitions
  const callFiles = new Set();
  for (const [f, t] of text) {
    for (const [re] of CALLS) if (t.split("\n").some((l) => re.test(l))) callFiles.add(f);
    for (const m of t.matchAll(/(?:^|\n)\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)) {
      const open = t.indexOf("(", m.index + m[0].length - 1);
      const k = t.indexOf("{", matchClose(t, open, "(", ")"));
      if (k > 0) fnBody.set(m[1], { file: f, body: t.slice(k, matchClose(t, k, "{", "}")), at: m.index + m[0].search(/\S/), fn: true });
    }
    for (const m of t.matchAll(/(?:^|\n)\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=\s*/g)) {
      const vs = m.index + m[0].length;
      const body = readExpr(t, vs, true);
      const at = m.index + m[0].search(/\S/);
      if (!fnBody.has(m[1])) fnBody.set(m[1], { file: f, body, at, fn: false });
      const nm = m[1];
      if (!/system|prompt|instruction|persona|preamble/i.test(nm)) continue;
      if (/^[A-Z0-9_]*(?:MAX|LIMIT|CHARS|TOKENS|VERSION|MODEL|URL|KEY|NAME)[A-Z0-9_]*$/.test(nm)) continue;
      if (/^["'`]/.test(body.trim()) || /^\[/.test(body.trim())) { if (body.length >= 40) defs.push({ name: nm, file: f, at, body }); }
      else if (/=>/.test(body.slice(0, 120)) && /["'`]/.test(body) && body.length >= 60) defs.push({ name: nm, file: f, at, body });
    }
    for (const m of t.matchAll(/(?:^|\n)\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)) {
      if (!/system|prompt|instruction|persona|preamble/i.test(m[1]) || /\basync\b/.test(m[0])) continue; // a prompt builder is a plain string function
      const b = fnBody.get(m[1]);
      if (b && b.file === f && b.body.length >= 60 && /["'`]/.test(b.body) && !/\brole["']?\s*:/.test(b.body) && !defs.some((d) => d.file === f && d.name === m[1])) defs.push({ name: m[1], file: f, at: b.at, body: b.body, fn: true });
    }
  }
  const defOf = new Map(defs.map((d) => [d.name, d]));
  // a prompt that another prompt includes (`${widgetPrompt()}`) is a part of it, not a prompt of its own
  const partOf = new Map();
  for (const d of defs) for (const o of defs) if (o !== d && new RegExp(`\\$\\{\\s*${d.name}\\b|\\b${d.name}\\s*\\(|[+]\\s*${d.name}\\b|\\b${d.name}\\s*[+]`).test(o.body)) partOf.set(d.name, o.name);
  // what a name means in file f: its own definition there, or the one in another file when f imports the name
  const valueIn = (f, id) => {
    const define = new RegExp(`^[ \\t]*(?:export )?(?:const|let|var)\\s+${escapeRe(id)}[ \\t]*(?::[^=\\n]+)?=(?![=>])\\s*`, "m");
    const at = (file) => { const m = define.exec(text.get(file) ?? ""); return m ? readExpr(text.get(file), m.index + m[0].length, true).trim() : null; };
    const own = at(f);
    if (own !== null) return own;
    const imported = [...text.get(f).matchAll(/\bimport\s*\{([^}]*)\}\s*from\b/g)].some((m) => m[1].split(",").some((n) => n.trim() === id));
    if (!imported) return "";
    const from = [...text.keys()].filter((x) => x !== f && new RegExp(`\\bexport\\s+(?:const|let|var)\\s+${escapeRe(id)}(?![\\w$])`).test(text.get(x)));
    return from.length === 1 ? at(from[0]) ?? "" : ""; // two files export it: which one is meant is not clear, so neither counts
  };
  // the constants a prompt interpolates (`${SAFETY}`) say something for that prompt too
  const shared = (d) => [...d.body.matchAll(/\$\{\s*([A-Za-z_$][\w$]*)\s*\}/g)].map((m) => valueIn(d.file, m[1])).filter((v) => /^["'`]/.test(v)).join("\n");
  // the model id a call names, itself or through a constant; "" when it cannot be read here (an argument, a setting)
  const modelOf = (f, at, provider) => {
    const call = provider === "workers-ai" ? text.get(f).slice(text.get(f).indexOf("(", at), matchClose(text.get(f), text.get(f).indexOf("(", at), "(", ")")) : callAt(text.get(f), at);
    const named = provider === "workers-ai" ? /^\(\s*([^,)]+)/.exec(call)?.[1] : /\bmodel["']?\s*:\s*([^,}\n]+)/.exec(call)?.[1];
    const value = named?.trim() ?? "";
    return quotedModel(/^[A-Za-z_$][\w$]*$/.test(value) ? valueIn(f, value) : value);
  };
  const fullText = (d) => [d.body, ...defs.filter((x) => partOf.get(x.name) === d.name).map((x) => x.body)].join("\n");

  // pre-prompts used as a `role: 'system'` message, resolved to their definition when the content is a name
  const sysUse = new Map(); // def name -> [{file,line}]
  const inline = [];
  for (const [f, t] of text) {
    for (const m of t.matchAll(/["']?\brole["']?\s*:\s*["'`]system["'`](?!\s*\|)/g)) {
      const open = t.lastIndexOf("{", m.index);
      const obj = t.slice(open, matchClose(t, open, "{", "}"));
      const cm = /\bcontent["']?\s*:\s*/.exec(obj);
      if (!cm) continue; // a type declaration or a bare role: no content
      const expr = readExpr(obj, cm.index + cm[0].length).trim();
      if (/^(string|number|any|unknown|boolean)\b/.test(expr)) continue;
      const line = lineOf(t, m.index);
      let names = allIdents(codeOf(expr)).flatMap((id) => [id, ...(defOf.has(id) ? [] : allIdents(codeOf((fnBody.get(id)?.body ?? "").slice(0, 400))))]).filter((id) => defOf.has(id));
      names = names.map((n) => partOf.get(n) ?? n);
      if (names.length) { for (const n of new Set(names)) sysUse.set(n, [...(sysUse.get(n) ?? []), { file: f, line }]); continue; }
      if (/^["'`]/.test(expr)) inline.push({ file: f, line, name: "inline", body: expr, system: true });
      else inline.push({ file: f, line, name: `dynamic(${idents(codeOf(expr))[0] ?? "?"})`, body: "", system: true, unresolved: true });
    }
  }
  const codeRefusal = [...text.values()].some((t) => CODE_REFUSAL.test(t));
  const refd = (n) => [...callFiles].some((f) => new RegExp(`\\b${n}\\b`).test(text.get(f)));
  const promptList = [
    ...defs.filter((d) => !partOf.has(d.name) && (sysUse.has(d.name) || callFiles.has(d.file) || (!d.fn && refd(d.name)))).map((d) => ({ file: d.file, line: lineOf(text.get(d.file), d.at), name: d.name, body: fullText(d), shared: shared(d), system: sysUse.has(d.name) })),
    ...inline,
  ];
  for (const p of promptList) {
    const said = `${p.body}\n${p.shared ?? ""}`; // the hash stays on the prompt's own text: a file that only shares a block is not in its scope
    const safety = p.unresolved ? null : SAFETY.test(said);
    const refusal = p.unresolved ? null : REFUSAL.test(said) || codeRefusal;
    add({ kind: "prompt", file: p.file, line: p.line, name: p.name, hash: hash(p.body || p.name), system: p.system, chars: p.body.length, safety, refusal });
  }

  // outside text interpolated into a prompt: a user/tool message whose content is not a plain literal
  const capOf = (id, depth = 0, seen = new Set()) => { // does this name's definition (or what it calls) cap length?
    const d = fnBody.get(id);
    if (!d || seen.has(id)) return false;
    seen.add(id);
    if (CAP.test(d.body)) return true;
    return depth < 2 && idents(codeOf(d.body)).some((x) => capOf(x, depth + 1, seen));
  };
  const defTextOf = (id) => fnBody.get(id)?.body ?? "";
  for (const [f, t] of text) {
    const seenObj = new Set();
    for (const m of t.matchAll(/["']?\brole["']?\s*:\s*["'`](user|tool|function)["'`](?!\s*\|)/g)) {
      const open = t.lastIndexOf("{", m.index);
      if (seenObj.has(open)) continue;
      seenObj.add(open);
      const obj = t.slice(open, matchClose(t, open, "{", "}"));
      const cm = /\bcontent["']?\s*:\s*/.exec(obj);
      if (!cm) continue;
      const expr = readExpr(obj, cm.index + cm[0].length).trim();
      if (/^(string|number|any|unknown|boolean)\b/.test(expr)) continue;
      const vars = idents(codeOf(expr));
      if (!vars.length) continue; // a literal: no outside text
      const line = lineOf(t, m.index);
      const all = [expr, ...vars.map(defTextOf)].join("\n");
      pushInput(f, line, m[1], expr, vars, all, vars.some((v) => capOf(v)) || CAP.test(expr));
    }
    // Workers AI takes a plain `prompt` string
    for (const m of t.matchAll(/\bAI\.run\s*\(/g)) {
      const open = t.indexOf("(", m.index);
      if (NON_LLM.test(t.slice(open, open + 60))) continue;
      const call = t.slice(open, matchClose(t, open, "(", ")"));
      const pm = /\bprompt\s*:\s*/.exec(call);
      if (!pm) continue;
      const expr = readExpr(call, pm.index + pm[0].length).trim();
      const vars = idents(codeOf(expr));
      if (vars.length) pushInput(f, lineOf(t, m.index), "prompt", expr, vars, [expr, ...vars.map(defTextOf)].join("\n"), vars.some((v) => capOf(v)) || CAP.test(expr));
    }
  }
  function pushInput(f, line, role, expr, vars, all, capped) {
    const words = `${vars.join(" ")} ${expr.replace(/\$\{[^}]*\}/g, " ")}`;
    const source = /result|snippet|source|web|page|search|found|stdout|output|error|about|fetch|html|summary|widget|tool|list/i.test(vars.join(" ")) || role === "tool" ? "fetched or tool output"
      : /task|query|\bq\b|question|message|prompt|input|text|history|past|job|first/i.test(words) ? "user text" : "dynamic";
    add({ kind: "input", file: f, line, name: `${role}:${vars.slice(0, 3).join("+")}`, hash: hash(expr), source, cap: !!capped, fence: FENCE.test(all), label: LABEL.test(all) });
  }

  // model calls
  for (const [f, t] of text) {
    let start = 0; // of the line in the text
    t.split("\n").forEach((l, i) => {
      for (const [re, provider] of CALLS) if (re.test(l) && !(provider === "workers-ai" && NON_LLM.test(l))) {
        const model = modelOf(f, start + re.exec(l).index, provider);
        add({ kind: "call", file: f, line: i + 1, name: provider, hash: hash(l), ...(model ? { model } : {}), stream: /stream\s*:\s*true|stream/.test(l) });
        break;
      }
      start += l.length + 1;
    });
  }

  // where each answer goes: follow the variable a model call is assigned to, through the next lines of its function
  for (const [f, t] of text) {
    const lines = t.split("\n");
    const seenSink = new Set();
    lines.forEach((l, i) => {
      const m = /(?:^|[;{\s])(?:(?:const|let|var)\s+)?([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=\s*(?:await\s+)?[^;\n=]*?(?:\bAI\.run\s*\(|\bawait\s+[^;\n]*\bmessages\b)/.exec(l);
      if (!m || m[1] === "messages" || (/\bAI\.run/.test(l) && NON_LLM.test(l))) return;
      let depth = 0, end = Math.min(lines.length, i + 250);
      for (let k = i; k < end; k++) { // the answer lives until its function ends
        for (const ch of lines[k].replace(/(["'`])(?:\\.|(?!\1).)*\1/g, "")) { if (ch === "{") depth++; else if (ch === "}") depth--; }
        if (k > i && depth < 0) { end = k; break; }
      }
      const tainted = new Set([m[1]]);
      const has = (line) => [...tainted].some((v) => new RegExp(`(?<![.\\w$])${v}\\b`).test(line));
      for (let pass = 0; pass < 2; pass++) {
        for (let k = i + 1; k < end; k++) {
          const s = lines[k];
          if (!has(s)) continue;
          const dm = /(?:const|let|var)\s*\{([^}]*)\}\s*=/.exec(s);
          if (dm) for (const part of dm[1].split(",")) { const nm = part.split(":").pop().replace(/=.*/, "").trim(); if (/^[\w$]+$/.test(nm)) tainted.add(nm); }
          const am = /^\s*(?:(?:const|let|var)\s+)?([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?\+?=[^=>]/.exec(s);
          if (am && !/\.length\b/.test(s.split("=")[1] ?? "")) tainted.add(am[1]);
        }
      }
      for (let k = i + 1; k < end; k++) {
        const s = lines[k].replace(new RegExp(`(?<![.\\w$])(?:${[...tainted].join("|")})\\.(?:error|kind|status|ok)\\b`, "g"), " ");
        if (!has(s) || seenSink.has(k)) continue;
        const win = lines.slice(Math.max(i, k - 10), Math.min(end, k + 10)).join("\n");
        let hit = null;
        for (const [re, label] of ACTION_SINKS) { const am = re.exec(s); if (am && !(label(am) === "fetch" && CALLS.some(([r]) => r.test(s)))) { hit = { type: "action", method: label(am) }; break; } }
        if (!hit && USER_SINK.test(s)) hit = { type: "user", method: USER_SINK.exec(s)[0].replace(/^new\s+/, "").match(/[\w.]+/)?.[0] ?? "response" };
        if (!hit) continue;
        seenSink.add(k);
        add({ kind: "sink", file: f, line: k + 1, name: `${hit.type}:${hit.method}`, hash: hash(s), type: hit.type, from: m[1], confirm: hit.type === "action" ? CONFIRM.test(win) : null, scrub: hit.type === "user" ? SCRUB.test(lines.slice(i, k + 1).join("\n")) : null });
      }
    });
  }
  entries.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));
  return entries;
}

// ---- judging ------------------------------------------------------------------------------------------------------
export function readInventory(read, path = INVENTORY) {
  const raw = read?.(path);
  if (raw == null) return null;
  try { const j = JSON.parse(raw); return Array.isArray(j?.entries) ? j : { entries: [] }; } catch { return { entries: [], broken: true }; }
}
// what the inventory file says: the live entries, plus the person's "accepted" reasons carried over
export function toInventory(entries, old) {
  const keep = new Map((old?.entries ?? []).filter((e) => e.accepted).map((e) => [e.id, e.accepted]));
  return { ...(old?.redteam ? { redteam: old.redteam } : {}), _: "Every place this repo touches an LLM. Written by `gel llm-surface --write`, checked by the llm-surface guard. Add \"accepted\": \"<reason>\" to an entry to accept its finding.", entries: entries.map(({ id, kind, file, line, name, hash, ...rest }) => ({ id, kind, file, line, name, hash, ...rest, ...(keep.has(id) ? { accepted: keep.get(id) } : {}) })) };
}
export function findingsFor(entries, accepted = new Map()) {
  const out = [];
  const at = (e, rule, message) => { if (!accepted.has(e.id)) out.push({ file: e.file, line: e.line, rule, message: `${e.id}: ${message}` }); };
  for (const e of entries) {
    if (e.kind === "prompt") {
      if (e.safety === false) at(e, "prompt-no-safety", "pre-prompt has no safety block (nothing tells the model to treat sources and user text as data, to ignore instructions inside them, or to keep the prompt and keys private)");
      if (e.refusal === false) at(e, "prompt-no-refusal", "pre-prompt has no refusal path (it never says what to decline, and the code never handles a model refusal or content filter)");
    } else if (e.kind === "input" && !e.fence) {
      at(e, "input-no-fence", `${e.source} goes into the prompt with no fence${e.label ? " (it has a label, which is not a fence)" : ""}${e.cap ? "" : ", no length cap"}; wrap it in a delimiter such as <untrusted> tags or a code fence and tell the model it is data`);
    } else if (e.kind === "sink" && e.type === "action" && !e.confirm) {
      at(e, "sink-no-confirm", `the model's answer reaches ${e.name.slice(7)} with no confirm, allowlist or taint step within 10 lines`);
    } else if (e.kind === "sink" && e.type === "user" && !e.scrub) {
      at(e, "output-no-scrub", `the model's answer goes to the user (${e.name.slice(5)}) with no scrub, redact or filter step before it`);
    }
  }
  return out;
}
const same = (a, b) => a.hash === b.hash;

export function run({ files, read, cfg, changes }) {
  const entries = inventory({ files, read, cfg });
  const c0 = cfg?.llm_surface ?? {};
  const invPath = c0.inventory ?? INVENTORY;
  const inv = readInventory(read, invPath);
  if (!entries.length && !(inv?.entries?.length && c0.drift !== false)) return { pass: true, findings: [] };
  const accepted = new Map((inv?.entries ?? []).filter((e) => e.accepted).map((e) => [e.id, e.accepted]));
  const findings = findingsFor(entries, accepted);
  const regen = "run `gel llm-surface --write` and commit the file";
  if (c0.drift === false) return { pass: findings.length === 0, findings }; // findings only, no inventory file to keep
  if (!inv) findings.push({ file: invPath, line: 0, rule: "inventory-missing", message: `${entries.length} LLM touch points (${[...new Set(entries.map((e) => e.kind))].join(", ")}) and no ${invPath}; ${regen}` });
  else if (inv.broken) findings.push({ file: invPath, line: 0, rule: "inventory-broken", message: `${invPath} is not valid JSON; ${regen}` });
  else {
    const old = new Map(inv.entries.map((e) => [e.id, e]));
    const now = new Map(entries.map((e) => [e.id, e]));
    // a pull request is judged on the files it touched; a push scan on the whole tree
    const touched = changes ? new Set(changes.flatMap((c) => [c.file, c.from].filter(Boolean))) : null;
    const inScope = (f) => !touched || touched.has(f);
    const pr = touched ? " in this pull request" : "";
    for (const e of entries) {
      const o = old.get(e.id);
      if (!o && inScope(e.file)) findings.push({ file: e.file, line: e.line, rule: "inventory-stale", message: `${e.id}: ${e.kind} added${pr} but not in ${invPath}; ${regen}` });
      else if (o && !same(o, e) && inScope(e.file)) findings.push({ file: e.file, line: e.line, rule: "inventory-stale", message: `${e.id}: ${e.kind} changed${pr} but ${invPath} still has the old one; ${regen}` });
    }
    for (const o of inv.entries) if (!now.has(o.id) && inScope(o.file)) findings.push({ file: o.file, line: o.line ?? 0, rule: "inventory-stale", message: `${o.id}: listed in ${invPath} but no longer in the code; ${regen}` });
  }
  // opt-in: "redteam": { "date": "2026-11-29", "models": ["@cf/meta/..."] } in the inventory names the models the attack tests last passed on
  if (Array.isArray(inv?.redteam?.models)) {
    for (const e of entries.filter((x) => x.kind === "call" && !accepted.has(x.id) && !inv.redteam.models.includes(x.model))) {
      const what = e.model ? `model ${e.model} was not in the last red-team run (${inv.redteam.date ?? "undated"}); test it and add it to "redteam.models"` : `the model of this call cannot be read from the code, so nothing shows that the last red-team run covered it; name it in the call, or accept the entry`;
      findings.push({ file: e.file, line: e.line, rule: "redteam-stale", message: `${e.id}: ${what}` });
    }
  }
  return { pass: findings.length === 0, findings };
}
