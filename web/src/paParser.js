/**
 * Pure JavaScript recursive-descent parser for the Sequence Diagram subset
 * (plus compatible attributes) of the SBC Revised Process Algebra grammar.
 *
 * Emits schema.json v1.0 intermediate documents compatible with parser.py
 * and web/src/renderer.js. Zero external dependencies.
 */

export const SCHEMA_VERSION = "1.0";

const KEYWORDS = new Set([
  "strict", "seq", "alt", "par", "ref", "raise",
  "neg", "critical", "opt", "break", "assert",
  "ignore", "consider", "loop", "pseudo", "fork", "join"
]);

const CF_PREFIX_KINDS = new Set([
  "KW_NEG", "KW_CRITICAL", "KW_OPT", "KW_BREAK", "KW_ASSERT",
  "KW_IGNORE", "KW_CONSIDER", "KW_LOOP", "KW_STRICT", "KW_SEQ",
  "KW_ALT", "KW_PAR"
]);

const VALID_NATURES = new Set(["call", "return", "combined"]);
const VALID_MESSAGE_TYPES = new Set([
  "synchronous", "asynchronous", "reply", "self",
  "create", "destroy", "found", "lost"
]);
const VALID_ROLES = new Set([
  "participant", "actor", "boundary", "control", "entity", "database"
]);

export class ParseError extends Error {
  constructor(message, position = null, source = null) {
    super(formatParseError(message, position, source));
    this.name = "ParseError";
    this.rawMessage = message;
    this.position = position;
    this.source = source;
  }
}

function formatParseError(message, position, source) {
  if (position == null || !source) return message;
  const pos = Math.max(0, Math.min(position, source.length));
  const lineStart = source.lastIndexOf("\n", pos - 1) + 1;
  const lineEndIdx = source.indexOf("\n", pos);
  const lineEnd = lineEndIdx === -1 ? source.length : lineEndIdx;
  const lineNum = source.slice(0, pos).split("\n").length;
  const colNum = pos - lineStart + 1;
  return `${message} (line ${lineNum}, col ${colNum})\n  ${source.slice(lineStart, lineEnd)}\n  ${" ".repeat(colNum - 1)}^`;
}

export function splitTopLevel(text, delimiter = ",") {
  const parts = [];
  let current = "";
  let pDepth = 0;
  let bDepth = 0;
  let cDepth = 0;
  let quote = null;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote !== null) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
    } else if (ch === "(") {
      pDepth++;
      current += ch;
    } else if (ch === ")") {
      pDepth = Math.max(0, pDepth - 1);
      current += ch;
    } else if (ch === "[") {
      bDepth++;
      current += ch;
    } else if (ch === "]") {
      bDepth = Math.max(0, bDepth - 1);
      current += ch;
    } else if (ch === "{") {
      cDepth++;
      current += ch;
    } else if (ch === "}") {
      cDepth = Math.max(0, cDepth - 1);
      current += ch;
    } else if (ch === delimiter && pDepth === 0 && bDepth === 0 && cDepth === 0) {
      parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  const tail = current.trim();
  if (tail || parts.length) parts.push(tail);
  return parts.filter(Boolean);
}

function stripOuterBrackets(text) {
  const s = String(text ?? "").trim();
  if (s.length >= 2 && s.startsWith("[") && s.endsWith("]")) {
    return s.slice(1, -1).trim();
  }
  return s;
}

function normalizeParamList(value) {
  if (value == null) return [];
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  const s = String(value).trim();
  if (!s || s === "-" || s === "∅" || s.toLowerCase() === "none") return [];
  return splitTopLevel(s, ",");
}

export function formatInteractionLabel(guard, operation, inputs, outputs, nature = "call") {
  const prefix = guard ? `[${guard}] ` : "";
  const inStr = (inputs || []).join(", ");
  const outStr = (outputs || []).join(", ");

  if (operation) {
    const base = `${operation}(${inStr})`;
    return outStr ? `${prefix}${base}: ${outStr}` : `${prefix}${base}`;
  }
  if (nature === "return" && outStr) return `${prefix}${outStr}`;
  if (inStr && outStr) return `${prefix}(${inStr}): ${outStr}`;
  if (outStr) return `${prefix}${outStr}`;
  if (inStr) return `${prefix}(${inStr})`;
  return prefix.trim();
}

function pickField(row, aliases, fallback = "") {
  for (const key of aliases) {
    if (row[key] !== undefined && row[key] !== null) return row[key];
  }
  const lowered = {};
  for (const [k, v] of Object.entries(row)) {
    lowered[k.trim().toLowerCase()] = v;
  }
  for (const key of aliases) {
    const lk = key.toLowerCase();
    if (lowered[lk] !== undefined && lowered[lk] !== null) return lowered[lk];
  }
  return fallback;
}

export function normalizeGitTable(source) {
  if (!source) return {};
  if (typeof source === "string") {
    const trimmed = source.trim();
    if (!trimmed) return {};
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      return normalizeGitTable(JSON.parse(trimmed));
    }
    throw new ParseError("Browser GIT loader expects a JSON object, JSON array, or JS object");
  }

  const out = {};
  if (Array.isArray(source)) {
    source.forEach((row, idx) => {
      if (!row || typeof row !== "object") {
        throw new ParseError(`GIT entry at index ${idx} must be an object`);
      }
      const id = String(pickField(row, ["id", "i", "interaction", "symbol", "name"], "")).trim();
      if (!id) throw new ParseError(`GIT entry at index ${idx} is missing an 'id' field`);
      out[id] = normalizeGitEntry(id, row);
    });
    return out;
  }

  if (typeof source === "object") {
    if (source.interactions && typeof source.interactions === "object") {
      return normalizeGitTable(source.interactions);
    }
    for (const [id, raw] of Object.entries(source)) {
      const entry = normalizeGitEntry(id, raw);
      out[entry.id] = entry;
    }
    return out;
  }
  throw new ParseError(`Unsupported GIT table type: ${typeof source}`);
}

function normalizeGitEntry(id, raw) {
  const iid = String(id).trim();
  if (!iid) throw new ParseError("GIT interaction id must be non-empty");

  let guardRaw = "";
  let callerRaw = "";
  let natureRaw = "call";
  let calleeRaw = "";
  let opRaw = "";
  let inRaw = [];
  let outRaw = [];
  let actRaw = "";
  let msgTypeRaw = "";
  let selfSideRaw = "";

  if (Array.isArray(raw)) {
    if (raw.length !== 8 && raw.length !== 9) {
      throw new ParseError(`GIT tuple '${iid}' must have 8 or 9 elements; got ${raw.length}`);
    }
    [guardRaw, callerRaw, natureRaw, calleeRaw, opRaw, inRaw, outRaw, actRaw] = raw;
    if (raw.length === 9) msgTypeRaw = raw[8];
  } else if (raw && typeof raw === "object") {
    guardRaw = pickField(raw, ["guard", "C", "condition"], "");
    callerRaw = pickField(raw, ["caller", "Xi", "xi", "Ξ", "from", "source"], "");
    natureRaw = pickField(raw, ["nature", "N", "kind", "type"], "call");
    calleeRaw = pickField(raw, ["callee", "Gamma", "gamma", "Γ", "to", "target"], "");
    opRaw = pickField(raw, ["operation", "Lambda", "lambda", "Λ", "method", "message"], "");
    inRaw = pickField(raw, ["inputs", "Theta_in", "theta_in", "Θ_in", "in", "params"], []);
    outRaw = pickField(raw, ["outputs", "Theta_out", "theta_out", "Θ_out", "out", "return"], []);
    actRaw = pickField(raw, ["actions", "Pi", "pi", "Π", "action", "code"], "");
    msgTypeRaw = pickField(raw, ["message_type", "arrow", "style"], "");
    selfSideRaw = pickField(raw, ["self_side", "side"], "");
  } else {
    throw new ParseError(`Unsupported GIT entry for '${iid}'`);
  }

  let guard = stripOuterBrackets(guardRaw);
  if (guard === "-" || guard === "∅") guard = "";
  let caller = String(callerRaw ?? "").trim();
  if (caller === "-" || caller === "∅" || caller === "*") caller = "";
  let callee = String(calleeRaw ?? "").trim();
  if (callee === "-" || callee === "∅" || callee === "*") callee = "";
  const nature = String(natureRaw || "call").trim().toLowerCase();
  let operation = String(opRaw ?? "").trim();
  if (operation === "-" || operation === "∅") operation = "";
  const inputs = normalizeParamList(inRaw);
  const outputs = normalizeParamList(outRaw);
  let actions = String(actRaw ?? "").trim();
  if (actions === "-" || actions === "∅") actions = "";
  let messageType = String(msgTypeRaw ?? "").trim().toLowerCase();
  const selfSide = String(selfSideRaw ?? "").trim().toLowerCase();

  if (!VALID_NATURES.has(nature)) {
    throw new ParseError(`GIT entry '${iid}' has invalid nature '${nature}'`);
  }
  if (messageType && !VALID_MESSAGE_TYPES.has(messageType)) {
    throw new ParseError(`GIT entry '${iid}' has invalid message_type '${messageType}'`);
  }
  if (!messageType) {
    if (!caller && callee) messageType = "found";
    else if (caller && !callee) messageType = "lost";
    else if (caller && caller === callee) messageType = "self";
    else if (nature === "return") messageType = "reply";
    else messageType = "synchronous";
  }

  if (messageType !== "found" && !caller) {
    throw new ParseError(`GIT entry '${iid}' is missing required caller (Xi)`);
  }
  if (messageType !== "lost" && !callee) {
    throw new ParseError(`GIT entry '${iid}' is missing required callee (Gamma)`);
  }

  const label = formatInteractionLabel(guard, operation, inputs, outputs, nature);
  const entry = {
    id: iid,
    guard,
    caller,
    nature,
    callee,
    message_type: messageType,
    operation,
    inputs,
    outputs,
    actions,
    label,
    label_length: label.length
  };
  if (selfSide === "left" || selfSide === "right") {
    entry.self_side = selfSide;
  }
  return entry;
}

function tokenize(source) {
  const tokens = [];
  let pos = 0;
  const len = source.length;

  function readDelimited(openCh, closeCh, tokenKind) {
    const start = pos;
    let depth = 0;
    let quote = null;
    while (pos < len) {
      const ch = source[pos];
      if (quote !== null) {
        if (ch === quote) quote = null;
        pos++;
        continue;
      }
      if (ch === "'" || ch === '"') {
        quote = ch;
        pos++;
        continue;
      }
      if (ch === openCh) depth++;
      else if (ch === closeCh) {
        depth--;
        if (depth === 0) {
          pos++;
          return { kind: tokenKind, value: source.slice(start + 1, pos - 1).trim(), start, end: pos };
        }
      }
      pos++;
    }
    throw new ParseError(`Unclosed '${openCh}'`, start, source);
  }

  while (pos < len) {
    const ch = source[pos];
    if (/\s/.test(ch)) {
      pos++;
      continue;
    }
    const start = pos;
    if (source.startsWith(">>", pos)) {
      pos += 2;
      tokens.push({ kind: "STRICT_OP", value: ">>", start, end: pos });
    } else if (ch === ".") {
      pos++;
      tokens.push({ kind: "STRICT_OP", value: ".", start, end: pos });
    } else if (ch === "(") {
      pos++;
      tokens.push({ kind: "LPAREN", value: "(", start, end: pos });
    } else if (ch === ")") {
      pos++;
      tokens.push({ kind: "RPAREN", value: ")", start, end: pos });
    } else if (ch === ":") {
      pos++;
      tokens.push({ kind: "COLON", value: ":", start, end: pos });
    } else if (ch === ",") {
      pos++;
      tokens.push({ kind: "COMMA", value: ",", start, end: pos });
    } else if (ch === "*") {
      pos++;
      tokens.push({ kind: "STAR", value: "*", start, end: pos });
    } else if (ch === "[") {
      tokens.push(readDelimited("[", "]", "BRACKET"));
    } else if (ch === "◉" || ch === "©") {
      pos++;
      tokens.push({ kind: "TERMINAL", value: ch, start, end: pos });
    } else if (ch === "0" && (pos + 1 >= len || !/[A-Za-z0-9_]/.test(source[pos + 1]))) {
      pos++;
      tokens.push({ kind: "ZERO", value: "0", start, end: pos });
    } else if (/[0-9]/.test(ch)) {
      while (pos < len && /[0-9]/.test(source[pos])) pos++;
      tokens.push({ kind: "INT", value: source.slice(start, pos), start, end: pos });
    } else if (/[A-Za-z_]/.test(ch)) {
      while (pos < len && /[A-Za-z0-9_]/.test(source[pos])) pos++;
      const word = source.slice(start, pos);
      const kind = KEYWORDS.has(word) ? `KW_${word.toUpperCase()}` : "IDENT";
      tokens.push({ kind, value: word, start, end: pos });
      if (kind === "KW_PSEUDO" || kind === "KW_FORK" || kind === "KW_JOIN") {
        let look = pos;
        while (look < len && /\s/.test(source[look])) look++;
        if (look < len && source[look] === "(") {
          pos = look;
          tokens.push(readDelimited("(", ")", "PAREN_RAW"));
        }
      }
    } else {
      throw new ParseError(`Unexpected character '${ch}'`, start, source);
    }
  }
  tokens.push({ kind: "EOF", value: "", start: len, end: len });
  return tokens;
}

function parseAttributes(raw) {
  const smd = new Set(["defer", "invariant"]);
  const ad = new Set(["swimlanes", "inlane", "notinlane", "interrupt", "accept", "catch", "activityFinal"]);
  const ctrl = new Set(["fork", "join"]);
  const classify = (n) => (smd.has(n) ? "smd" : ad.has(n) ? "ad" : ctrl.has(n) ? "control" : "custom");

  return splitTopLevel(raw, ",").map((item) => {
    const m = item.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(?:\((.*)\)|\[(.*)\]|=\s*(.+))$/);
    if (m) {
      const name = m[1];
      const args = m[2] != null ? splitTopLevel(m[2], ",") : m[3] != null ? splitTopLevel(m[3], ",") : [m[4].trim()];
      return { name, category: classify(name), args, raw: item };
    }
    return { name: item, category: classify(item), raw: item };
  });
}

function collectInteractionIds(node) {
  if (!node) return [];
  if (node.type === "interaction") return [node.id];
  if (node.type === "sequence") return node.children.flatMap(collectInteractionIds);
  if (node.type === "combined_fragment") return node.operands.flatMap((op) => collectInteractionIds(op.body));
  if (node.type === "annotated") return collectInteractionIds(node.body);
  return [];
}

function orderLifelines(ast, interactions, lifelineRoles = {}, externalLayout = null) {
  const refIds = collectInteractionIds(ast);
  const firstSeen = new Map();
  const outgoing = new Map();
  const incomingCount = new Map();
  let counter = 0;

  const register = (pid) => {
    if (pid && !firstSeen.has(pid)) {
      firstSeen.set(pid, counter++);
      outgoing.set(pid, new Map());
      incomingCount.set(pid, 0);
    }
  };

  const refSet = new Set(refIds);
  const orderedEntries = [];
  for (const id of refIds) {
    if (interactions[id]) orderedEntries.push(interactions[id]);
  }
  for (const [id, entry] of Object.entries(interactions)) {
    if (!refSet.has(id)) orderedEntries.push(entry);
  }

  for (const entry of orderedEntries) {
    const { caller, callee, nature } = entry;
    if (nature === "return") {
      register(callee);
      register(caller);
      if (caller && callee && caller !== callee) {
        outgoing.get(callee).set(caller, (outgoing.get(callee).get(caller) || 0) + 1);
        incomingCount.set(caller, incomingCount.get(caller) + 1);
      }
    } else {
      register(caller);
      register(callee);
      if (caller && callee && caller !== callee) {
        outgoing.get(caller).set(callee, (outgoing.get(caller).get(callee) || 0) + 1);
        incomingCount.set(callee, incomingCount.get(callee) + 1);
      }
    }
  }

  const ext = externalLayout || {};
  const extOrder = ext.lifeline_order || ext.lifelineOrder || [];
  const extX = ext.lifeline_x || ext.lifelineX || {};
  for (const pid of extOrder) register(String(pid));

  const remaining = new Set(firstSeen.keys());
  const placed = [];
  const placedSet = new Set();

  for (const pid of extOrder) {
    const spid = String(pid);
    if (remaining.has(spid)) {
      placed.push(spid);
      placedSet.add(spid);
      remaining.delete(spid);
    }
  }

  while (remaining.size > 0) {
    const roots = [...remaining].sort(
      (a, b) => incomingCount.get(a) - incomingCount.get(b) || firstSeen.get(a) - firstSeen.get(b)
    );
    const queue = [roots[0]];
    while (queue.length > 0) {
      const cur = queue.shift();
      if (placedSet.has(cur)) continue;
      placed.push(cur);
      placedSet.add(cur);
      remaining.delete(cur);
      const outMap = outgoing.get(cur);
      const nbrs = [...outMap.keys()].filter((n) => remaining.has(n));
      nbrs.sort((a, b) => outMap.get(b) - outMap.get(a) || firstSeen.get(a) - firstSeen.get(b));
      queue.push(...nbrs);
    }
  }

  return placed.map((pid, order) => {
    const role = VALID_ROLES.has(lifelineRoles[pid]) ? lifelineRoles[pid] : "participant";
    const item = { id: pid, name: pid, order, role };
    if (typeof extX[pid] === "number" && Number.isFinite(extX[pid])) {
      item.x = extX[pid];
    }
    return item;
  });
}

/**
 * Parse a Revised Process Algebra expression + GIT table into schema.json v1.0 JSON.
 */
export function parseProcessAlgebra(
  expression,
  gitTable = null,
  { title = null, lifelineRoles = {}, externalLayout = null, strictGit = false } = {}
) {
  if (typeof expression !== "string") {
    throw new ParseError("Process Algebra expression must be a string");
  }
  const interactions = normalizeGitTable(gitTable);
  const tokens = tokenize(expression);
  let idx = 0;
  const warnings = [];

  const peek = (off = 0) => tokens[Math.min(idx + off, tokens.length - 1)];
  const advance = () => {
    const t = tokens[idx];
    if (idx < tokens.length - 1) idx++;
    return t;
  };
  const expect = (kind, desc) => {
    const t = peek();
    if (t.kind !== kind) {
      throw new ParseError(`Expected ${desc || kind}, got '${t.value || t.kind}'`, t.start, expression);
    }
    return advance();
  };

  function isCfHeader() {
    const first = peek();
    if (!CF_PREFIX_KINDS.has(first.kind)) return false;
    let off = 1;
    if (first.kind === "KW_LOOP" && peek(off).kind === "LPAREN") {
      let depth = 0;
      while (true) {
        const t = peek(off);
        if (t.kind === "EOF") return false;
        if (t.kind === "LPAREN") depth++;
        else if (t.kind === "RPAREN") {
          depth--;
          off++;
          if (depth === 0) break;
          continue;
        }
        off++;
      }
    }
    if (peek(off).kind === "BRACKET") off++;
    return peek(off).kind === "COLON";
  }

  function parseNonNegInt() {
    const t = peek();
    if (t.kind === "ZERO") {
      advance();
      return 0;
    }
    if (t.kind === "INT") {
      advance();
      return Number.parseInt(t.value, 10);
    }
    throw new ParseError(`Expected non-negative integer, got '${t.value || t.kind}'`, t.start, expression);
  }

  function parseLoopBounds() {
    expect("LPAREN");
    const first = peek();
    if (first.kind === "RPAREN") {
      advance();
      return [null, null];
    }
    if (first.kind === "STAR") {
      advance();
      expect("RPAREN", "closing ')'");
      return [null, "*"];
    }
    const firstVal = parseNonNegInt();
    let loopMin = null;
    let loopMax = firstVal;
    if (peek().kind === "COMMA") {
      advance();
      loopMin = firstVal;
      if (peek().kind === "STAR") {
        advance();
        loopMax = "*";
      } else {
        loopMax = parseNonNegInt();
      }
    }
    expect("RPAREN", "closing ')'");
    if (typeof loopMax === "number" && loopMin !== null && loopMax < loopMin) {
      throw new ParseError(`loop max (${loopMax}) cannot be smaller than min (${loopMin})`, first.start, expression);
    }
    return [loopMin, loopMax];
  }

  function parseCombinedFragment(lparen) {
    const kw = advance();
    const kind = kw.value;
    let loopMin = null;
    let loopMax = null;
    let guard = null;
    let items = null;

    if (kind === "loop" && peek().kind === "LPAREN") {
      [loopMin, loopMax] = parseLoopBounds();
    }
    if (peek().kind === "BRACKET") {
      const b = advance();
      if (kind === "ignore" || kind === "consider") {
        items = splitTopLevel(b.value, ",");
        if (!items.length) throw new ParseError(`'${kind}[...]' cannot be empty`, b.start, expression);
      } else {
        guard = b.value || null;
      }
    }
    expect("COLON", "':' after fragment header");
    const body = parseAlt();
    const rparen = expect("RPAREN", "closing ')'");
    const span = { start: lparen.start, end: rparen.end };

    if (kind === "strict" || kind === "seq") {
      const mode = kind === "strict" ? "strict" : "weak";
      const children = body.type === "sequence" && body.mode === mode && !body.explicit_frame ? body.children : [body];
      return { type: "sequence", mode, operator: kind, explicit_frame: true, children, span };
    }
    if (kind === "alt" || kind === "par") {
      if (body.type === "combined_fragment" && body.kind === kind) {
        return { ...body, span, ...(guard !== null ? { guard } : {}) };
      }
      return { type: "combined_fragment", kind, guard, operands: [{ guard: null, body }], span };
    }
    const node = { type: "combined_fragment", kind, operands: [{ guard: null, body }], span };
    if (kind === "loop") {
      node.min = loopMin;
      node.max = loopMax;
      node.guard = guard;
    } else if (kind === "ignore" || kind === "consider") {
      node.items = items || [];
    } else if (kind === "opt" || kind === "break" || kind === "assert" || guard !== null) {
      node.guard = guard;
    }
    return node;
  }

  function parseParenthesized() {
    const lparen = expect("LPAREN");
    if (peek().kind === "BRACKET" && peek(1).kind === "COLON") {
      const br = expect("BRACKET");
      expect("COLON");
      const attributes = parseAttributes(br.value);
      const body = parseAlt();
      const rparen = expect("RPAREN", "closing ')'");
      const span = { start: lparen.start, end: rparen.end };
      return { type: "annotated", attributes, body, span };
    }
    if (isCfHeader()) {
      return parseCombinedFragment(lparen);
    }
    const inner = parseAlt();
    const rparen = expect("RPAREN", "closing ')'");
    return { ...inner, span: { start: lparen.start, end: rparen.end } };
  }

  function parsePrimary() {
    const t = peek();
    if (t.kind === "LPAREN") return parseParenthesized();
    if (t.kind === "KW_REF") {
      advance();
      const target = peek();
      if (target.kind !== "IDENT" && !target.kind.startsWith("KW_")) {
        throw new ParseError("Expected module name after 'ref'", target.start, expression);
      }
      advance();
      return { type: "ref", target: target.value, span: { start: t.start, end: target.end } };
    }
    if (t.kind === "KW_RAISE") {
      advance();
      const ev = expect("BRACKET", "'[event]' after 'raise'");
      if (!ev.value) throw new ParseError("raise[...] event cannot be empty", ev.start, expression);
      return { type: "raise", event: ev.value, span: { start: t.start, end: ev.end } };
    }
    if (t.kind === "KW_PSEUDO") {
      advance();
      const rawTok = expect("PAREN_RAW", "'(...)' after 'pseudo'");
      const parts = splitTopLevel(rawTok.value, ",");
      if (!parts.length) throw new ParseError("pseudo(...) cannot be empty", rawTok.start, expression);
      return {
        type: "pseudo",
        kind: parts[0],
        ...(parts.length > 1 ? { args: parts.slice(1) } : {}),
        raw: expression.slice(t.start, rawTok.end),
        span: { start: t.start, end: rawTok.end }
      };
    }
    if (t.kind === "KW_FORK" || t.kind === "KW_JOIN") {
      advance();
      let end = t.end;
      let args = [];
      if (peek().kind === "PAREN_RAW") {
        const rawTok = advance();
        args = splitTopLevel(rawTok.value, ",");
        end = rawTok.end;
      }
      return {
        type: "pseudo",
        kind: t.value,
        ...(args.length ? { args } : {}),
        raw: expression.slice(t.start, end),
        span: { start: t.start, end }
      };
    }
    if (t.kind === "ZERO") {
      advance();
      return { type: "terminal", kind: "stop", symbol: "0", span: { start: t.start, end: t.end } };
    }
    if (t.kind === "TERMINAL") {
      advance();
      return {
        type: "terminal",
        kind: t.value === "◉" ? "final" : "continue",
        symbol: t.value,
        span: { start: t.start, end: t.end }
      };
    }
    if (t.kind === "IDENT") {
      advance();
      if (t.value === "C" && !Object.hasOwn(interactions, "C")) {
        return { type: "terminal", kind: "continue", symbol: "C", span: { start: t.start, end: t.end } };
      }
      const resolved = Object.hasOwn(interactions, t.value);
      if (!resolved) {
        if (strictGit) {
          throw new ParseError(`Interaction '${t.value}' not found in GIT table`, t.start, expression);
        }
        warnings.push({
          code: "UNRESOLVED_INTERACTION",
          message: `Interaction '${t.value}' was not found in the GIT table.`,
          span: { start: t.start, end: t.end }
        });
      }
      return { type: "interaction", id: t.value, resolved, span: { start: t.start, end: t.end } };
    }
    throw new ParseError(`Unexpected token '${t.value || t.kind}'`, t.start, expression);
  }

  function parseStrict() {
    let node = parsePrimary();
    while (peek().kind === "STRICT_OP" || peek().kind === "KW_STRICT") {
      const op = advance().value;
      const rhs = parsePrimary();
      if (node.type === "sequence" && node.mode === "strict" && node.operator === op && !node.explicit_frame) {
        node.children.push(rhs);
        node.span = { start: node.span.start, end: rhs.span.end };
      } else {
        node = {
          type: "sequence",
          mode: "strict",
          operator: op,
          explicit_frame: false,
          children: [node, rhs],
          span: { start: node.span.start, end: rhs.span.end }
        };
      }
    }
    return node;
  }

  function parseWeak() {
    const first = parseStrict();
    if (peek().kind !== "KW_SEQ") return first;
    const children = [first];
    let end = first.span.end;
    while (peek().kind === "KW_SEQ") {
      advance();
      const nxt = parseStrict();
      children.push(nxt);
      end = nxt.span.end;
    }
    return {
      type: "sequence",
      mode: "weak",
      operator: "seq",
      explicit_frame: false,
      children,
      span: { start: first.span.start, end }
    };
  }

  function parsePar() {
    const first = parseWeak();
    if (peek().kind !== "KW_PAR") return first;
    const operands = [{ guard: null, body: first }];
    let end = first.span.end;
    while (peek().kind === "KW_PAR") {
      advance();
      const nxt = parseWeak();
      operands.push({ guard: null, body: nxt });
      end = nxt.span.end;
    }
    return {
      type: "combined_fragment",
      kind: "par",
      guard: null,
      operands,
      span: { start: first.span.start, end }
    };
  }

  function parseGuardedBranch() {
    if (peek().kind === "BRACKET" && peek(1).kind !== "COLON") {
      const g = advance();
      const body = parsePar();
      return [g.value, { ...body, span: { start: g.start, end: body.span.end } }];
    }
    return [null, parsePar()];
  }

  function parseAlt() {
    const [firstGuard, firstNode] = parseGuardedBranch();
    if (peek().kind !== "KW_ALT") {
      if (firstGuard !== null) {
        return {
          type: "combined_fragment",
          kind: "opt",
          guard: firstGuard,
          operands: [{ guard: null, body: firstNode }],
          span: firstNode.span
        };
      }
      return firstNode;
    }

    const operands = [{ guard: firstGuard, body: firstNode }];
    let end = firstNode.span.end;
    let sharedConds = [];

    while (peek().kind === "KW_ALT") {
      advance();
      if (operands.length === 1 && firstGuard === null && peek().kind === "BRACKET" && peek(1).kind !== "COLON") {
        const candidate = splitTopLevel(peek().value, ",");
        if (candidate.length >= 2) {
          advance();
          sharedConds = candidate;
          operands[0].guard = sharedConds[0];
          const body = parsePar();
          operands.push({ guard: sharedConds[1], body });
          end = body.span.end;
          continue;
        }
      }
      const [g, body] = parseGuardedBranch();
      const resolvedGuard = g !== null ? g : operands.length < sharedConds.length ? sharedConds[operands.length] : null;
      operands.push({ guard: resolvedGuard, body });
      end = body.span.end;
    }

    return {
      type: "combined_fragment",
      kind: "alt",
      guard: null,
      operands,
      span: { start: firstNode.span.start, end }
    };
  }

  if (peek().kind === "EOF") {
    throw new ParseError("Process Algebra expression cannot be empty", 0, expression);
  }
  const ast = parseAlt();
  if (peek().kind !== "EOF") {
    const t = peek();
    throw new ParseError(`Unexpected trailing token '${t.value || t.kind}'`, t.start, expression);
  }

  const lifelines = orderLifelines(ast, interactions, lifelineRoles, externalLayout);
  const metadata = { source_expression: expression, warnings };
  if (title !== null && title !== undefined) metadata.title = title;

  const doc = {
    schema_version: SCHEMA_VERSION,
    metadata,
    lifelines,
    interactions,
    ast
  };
  if (externalLayout) doc.external_layout = { ...externalLayout };
  return doc;
}
