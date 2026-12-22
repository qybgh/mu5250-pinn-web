// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Zero-Dependency Lexical CSS/JS Minifier & Bundler
 * Pure Node.js 22 ESM — zero external packages, deterministic offline output.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export function contentHash8(input) {
  return createHash("sha256").update(input).digest("hex").slice(0, 8);
}

export function hashedAssetName(stem, hash, ext) {
  return `${stem}.${hash}${ext}`;
}

export const SPDX_BANNER = "/*! SPDX-License-Identifier: Apache-2.0 */";

function isAsciiWhitespace(ch) {
  return ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f" || ch === "\v";
}

function isJsLineTerminator(ch) {
  return ch === "\n" || ch === "\r" || ch === "\u2028" || ch === "\u2029";
}

function isJsWhitespace(ch) {
  return (
    ch === " " ||
    ch === "\t" ||
    ch === "\v" ||
    ch === "\f" ||
    ch === "\u00A0" ||
    ch === "\uFEFF"
  );
}

function isAsciiDigit(ch) {
  return ch >= "0" && ch <= "9";
}

function isHexDigit(ch) {
  return (
    (ch >= "0" && ch <= "9") ||
    (ch >= "a" && ch <= "f") ||
    (ch >= "A" && ch <= "F")
  );
}

function isJsIdentStart(ch) {
  if (!ch) return false;
  if (
    (ch >= "a" && ch <= "z") ||
    (ch >= "A" && ch <= "Z") ||
    ch === "_" ||
    ch === "$" ||
    ch === "#" ||
    ch === "\\"
  ) {
    return true;
  }
  const code = ch.charCodeAt(0);
  return code > 127 && !isJsWhitespace(ch) && !isJsLineTerminator(ch);
}

function isJsIdentPart(ch) {
  if (!ch) return false;
  if (isAsciiDigit(ch)) return true;
  return isJsIdentStart(ch);
}

function isWordBoundaryChar(ch) {
  if (!ch) return false;
  if (
    (ch >= "a" && ch <= "z") ||
    (ch >= "A" && ch <= "Z") ||
    (ch >= "0" && ch <= "9") ||
    ch === "_" ||
    ch === "$" ||
    ch === "#" ||
    ch === "\\"
  ) {
    return true;
  }
  const code = ch.charCodeAt(0);
  return code > 127 && !isJsWhitespace(ch) && !isJsLineTerminator(ch);
}

/* ============================================================================
 * 1. CSS Lexical State-Machine Minifier
 * ========================================================================== */

/**
 * Determine whether a `:` at `colonIdx` inside `tokens` is inside a CSS declaration
 * (`property: value`) or parenthesized media/feature query (`(max-width: 600px)`),
 * as opposed to a selector pseudo-class/pseudo-element (`.parent :first-child {`).
 */
function isCssPropertyOrQueryColon(rawOut, nextSrc, nextIdx, parenDepth, braceDepth) {
  if (parenDepth > 0) return true;
  if (braceDepth <= 0) return false;
  // Scan ahead in source (skipping strings and comments) until first `{`, `;`, or `}`
  const len = nextSrc.length;
  let i = nextIdx;
  let pDepth = 0;
  while (i < len) {
    const ch = nextSrc[i];
    if (ch === "/" && nextSrc[i + 1] === "*") {
      i += 2;
      while (i < len && !(nextSrc[i] === "*" && nextSrc[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"') {
      const q = ch;
      i++;
      while (i < len && nextSrc[i] !== q) {
        if (nextSrc[i] === "\\") i += 2;
        else i++;
      }
      i++;
      continue;
    }
    if (ch === "(") {
      pDepth++;
      i++;
      continue;
    }
    if (ch === ")") {
      if (pDepth > 0) pDepth--;
      i++;
      continue;
    }
    if (pDepth === 0) {
      if (ch === ";" || ch === "}") return true;
      if (ch === "{") return false;
    }
    i++;
  }
  return rawOut.length >= 0;
}

function minifyCssBody(css) {
  const src = String(css ?? "");
  const len = src.length;
  let out = "";
  let i = 0;
  let pendingSpace = false;
  let braceDepth = 0;
  let parenDepth = 0;

  const NO_SPACE_BEFORE = new Set(["{", "}", ";", ",", ">", ")"]);
  const NO_SPACE_AFTER = new Set(["{", "}", ";", ",", ">", "("]);

  while (i < len) {
    const ch = src[i];

    // 1. Block comments /* ... */
    if (ch === "/" && src[i + 1] === "*") {
      i += 2;
      while (i < len && !(src[i] === "*" && src[i + 1] === "/")) {
        i++;
      }
      if (i >= len) {
        throw new Error("[minify-bundle] Unterminated CSS comment");
      }
      i += 2;
      continue;
    }

    // 2. Whitespace collapsing
    if (isAsciiWhitespace(ch)) {
      if (out.length > 0) pendingSpace = true;
      i++;
      while (i < len && isAsciiWhitespace(src[i])) i++;
      continue;
    }

    // 3. Quoted strings '...' or "..."
    if (ch === "'" || ch === '"') {
      if (pendingSpace) {
        const prev = out[out.length - 1];
        if (!NO_SPACE_AFTER.has(prev)) out += " ";
        pendingSpace = false;
      }
      const quote = ch;
      let str = quote;
      i++;
      while (i < len) {
        const c = src[i];
        if (c === "\\") {
          str += c;
          i++;
          if (i < len) {
            if (src[i] === "\r" && src[i + 1] === "\n") {
              str += "\r\n";
              i += 2;
            } else {
              str += src[i];
              i++;
            }
          }
          continue;
        }
        str += c;
        i++;
        if (c === quote) break;
      }
      out += str;
      continue;
    }

    // 4. url(...) literal preservation (only when `url(` is not part of a longer identifier like `my-url(`)
    const prevSrcChar = i > 0 ? src[i - 1] : "";
    const isUrlBoundary =
      i === 0 ||
      !(
        (prevSrcChar >= "a" && prevSrcChar <= "z") ||
        (prevSrcChar >= "A" && prevSrcChar <= "Z") ||
        (prevSrcChar >= "0" && prevSrcChar <= "9") ||
        prevSrcChar === "-" ||
        prevSrcChar === "_"
      );
    if (
      isUrlBoundary &&
      (ch === "u" || ch === "U") &&
      (src[i + 1] === "r" || src[i + 1] === "R") &&
      (src[i + 2] === "l" || src[i + 2] === "L") &&
      src[i + 3] === "("
    ) {
      if (pendingSpace) {
        const prev = out[out.length - 1];
        if (!NO_SPACE_AFTER.has(prev)) out += " ";
        pendingSpace = false;
      }
      let urlToken = src.slice(i, i + 4);
      i += 4;
      while (i < len) {
        const c = src[i];
        if (c === "'" || c === '"') {
          const q = c;
          urlToken += q;
          i++;
          while (i < len) {
            const sc = src[i];
            if (sc === "\\") {
              urlToken += sc;
              i++;
              if (i < len) {
                urlToken += src[i];
                i++;
              }
              continue;
            }
            urlToken += sc;
            i++;
            if (sc === q) break;
          }
          continue;
        }
        if (c === "\\") {
          urlToken += c;
          i++;
          if (i < len) {
            urlToken += src[i];
            i++;
          }
          continue;
        }
        urlToken += c;
        i++;
        if (c === ")") break;
      }
      out += urlToken;
      continue;
    }

    // 5. Colon handling: strip space around declaration/media-query `:`,
    //    but NEVER strip leading space before selector pseudo-classes (`.foo :hover`).
    if (ch === ":") {
      const isDeclColon = isCssPropertyOrQueryColon(out, src, i + 1, parenDepth, braceDepth);
      if (pendingSpace) {
        const prev = out[out.length - 1];
        if (!isDeclColon && !NO_SPACE_AFTER.has(prev)) {
          out += " ";
        }
        pendingSpace = false;
      }
      out += ":";
      i++;
      if (isDeclColon) {
        // Consume space after declaration/query colon unless custom property has empty value (`--x: ;`)
        let j = i;
        while (j < len && isAsciiWhitespace(src[j])) j++;
        if (j > i) {
          const nextCh = src[j];
          if (nextCh === ";" || nextCh === "}") {
            out += " ";
          }
          i = j;
        }
      }
      continue;
    }

    // 6. Structural delimiters & general tokens (preserving `+` / `-` spaces inside calc/min/max/clamp!)
    if (pendingSpace) {
      const prev = out[out.length - 1];
      if (!NO_SPACE_BEFORE.has(ch) && !NO_SPACE_AFTER.has(prev)) {
        out += " ";
      }
      pendingSpace = false;
    }

    if (ch === "}") {
      // Safely drop redundant trailing semicolon immediately before `}`
      if (out.endsWith(";")) {
        out = out.slice(0, -1);
      }
      if (braceDepth > 0) braceDepth--;
      out += "}";
      i++;
      continue;
    }

    if (ch === "{") {
      braceDepth++;
      out += "{";
      i++;
      continue;
    }

    if (ch === "(") {
      parenDepth++;
      out += "(";
      i++;
      continue;
    }

    if (ch === ")") {
      if (parenDepth > 0) parenDepth--;
      out += ")";
      i++;
      continue;
    }

    out += ch;
    i++;
  }

  return out.trim();
}

export function minifyCss(css, { banner = true } = {}) {
  const body = minifyCssBody(css);
  if (!banner) return body;
  return body ? `${SPDX_BANNER}\n${body}` : SPDX_BANNER;
}

/* ============================================================================
 * 2. JavaScript Lexical State-Machine Tokenizer, Minifier & Syntax Verifier
 * ========================================================================== */

const JS_KEYWORDS = new Set([
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "import",
  "in",
  "instanceof",
  "let",
  "new",
  "null",
  "of",
  "return",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
  "async",
]);

const REGEX_PRECEDING_KEYWORDS = new Set([
  "await",
  "case",
  "delete",
  "do",
  "else",
  "in",
  "instanceof",
  "new",
  "of",
  "return",
  "throw",
  "typeof",
  "void",
  "yield",
]);

const REGEX_PRECEDING_PUNCTS = new Set([
  "(",
  "[",
  "{",
  ",",
  ";",
  ":",
  "?",
  "=",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "**=",
  "<<=",
  ">>=",
  ">>>=",
  "&=",
  "^=",
  "|=",
  "&&=",
  "||=",
  "??=",
  "==",
  "===",
  "!=",
  "!==",
  "<",
  "<=",
  ">",
  ">=",
  "+",
  "-",
  "*",
  "**",
  "%",
  "<<",
  ">>",
  ">>>",
  "&",
  "|",
  "^",
  "!",
  "~",
  "&&",
  "||",
  "??",
  "=>",
  "...",
]);

const CONTROL_PAREN_KEYWORDS = new Set(["if", "while", "for", "with"]);

const EXPR_BRACE_PRECEDING_PUNCTS = new Set([
  "(",
  "[",
  "{",
  ",",
  ":",
  "?",
  "=",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "**=",
  "<<=",
  ">>=",
  ">>>=",
  "&=",
  "^=",
  "|=",
  "&&=",
  "||=",
  "??=",
  "==",
  "===",
  "!=",
  "!==",
  "<",
  "<=",
  ">",
  ">=",
  "+",
  "-",
  "*",
  "**",
  "/",
  "%",
  "<<",
  ">>",
  ">>>",
  "&",
  "|",
  "^",
  "!",
  "~",
  "&&",
  "||",
  "??",
  "=>",
  "...",
]);

const EXPR_BRACE_PRECEDING_KEYWORDS = new Set([
  "await",
  "case",
  "delete",
  "in",
  "instanceof",
  "new",
  "of",
  "return",
  "throw",
  "typeof",
  "void",
  "yield",
]);

function canStartRegExp(prevToken) {
  if (!prevToken) return true;
  if (prevToken.type === "template_head" || prevToken.type === "template_middle") {
    return true;
  }
  if (
    prevToken.type === "ident" ||
    prevToken.type === "number" ||
    prevToken.type === "string" ||
    prevToken.type === "regex" ||
    prevToken.type === "template_no_sub" ||
    prevToken.type === "template_tail"
  ) {
    return false;
  }
  if (prevToken.type === "keyword") {
    return REGEX_PRECEDING_KEYWORDS.has(prevToken.value);
  }
  if (prevToken.type === "punct") {
    if (prevToken.value === ")") {
      return Boolean(prevToken.afterControlHeader);
    }
    if (prevToken.value === "}") {
      return !prevToken.isExprBrace;
    }
    return REGEX_PRECEDING_PUNCTS.has(prevToken.value);
  }
  return false;
}

const PUNCTUATORS_SORTED = [
  ">>>=",
  "===",
  "!==",
  ">>>",
  "<<=",
  ">>=",
  "**=",
  "&&=",
  "||=",
  "??=",
  "...",
  "==",
  "!=",
  "<=",
  ">=",
  "<<",
  ">>",
  "**",
  "&&",
  "||",
  "??",
  "=>",
  "++",
  "--",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "&=",
  "|=",
  "^=",
];

/**
 * Scan template literal content starting right after opening `` ` `` or resuming `}`
 * until unescaped `` ` `` or `${`.
 */
function scanTemplateSpan(src, startIdx, prefixChar) {
  const len = src.length;
  let i = startIdx;
  let raw = prefixChar;
  while (i < len) {
    const ch = src[i];
    if (ch === "\\") {
      raw += ch;
      i++;
      if (i < len) {
        if (src[i] === "\r" && src[i + 1] === "\n") {
          raw += "\r\n";
          i += 2;
        } else {
          raw += src[i];
          i++;
        }
      }
      continue;
    }
    if (ch === "`") {
      raw += "`";
      i++;
      return { raw, nextIdx: i, hasSub: false };
    }
    if (ch === "$" && src[i + 1] === "{") {
      raw += "${";
      i += 2;
      return { raw, nextIdx: i, hasSub: true };
    }
    raw += ch;
    i++;
  }
  throw new Error("[minify-bundle] Unterminated JS template literal");
}

function tokenizeJs(js) {
  const src = String(js ?? "");
  const len = src.length;
  const tokens = [];
  let i = 0;
  let hadSpace = false;
  let hadNewline = false;
  let prevToken = null;
  let prevPrevToken = null;

  // Stack for `${ ... }` template expression brace nesting: each entry counts inner `{` depth
  const templateBraceStack = [];
  // Stack for `(` ... `)` to distinguish `if (x) /re/` from `(a + b) / 2`
  const parenStack = [];
  // Stack for `{` ... `}` to distinguish `{ block } /re/` from `({ a: 1 }) / 2`
  const braceStack = [];

  // Optional leading hashbang `#!...`
  if (src.startsWith("#!")) {
    while (i < len && !isJsLineTerminator(src[i])) i++;
  }

  function pushToken(tok) {
    tok.hadSpace = hadSpace;
    tok.hadNewline = hadNewline;
    tokens.push(tok);
    prevPrevToken = prevToken;
    prevToken = tok;
    hadSpace = false;
    hadNewline = false;
  }

  while (i < len) {
    const ch = src[i];

    // 1. Whitespace & line terminators
    if (isJsWhitespace(ch)) {
      hadSpace = true;
      i++;
      continue;
    }
    if (isJsLineTerminator(ch)) {
      hadNewline = true;
      if (ch === "\r" && src[i + 1] === "\n") i += 2;
      else i++;
      continue;
    }

    // 2. Single-line comment //...
    if (ch === "/" && src[i + 1] === "/") {
      i += 2;
      while (i < len && !isJsLineTerminator(src[i])) i++;
      hadSpace = true;
      continue;
    }

    // 3. Multi-line comment /*...*/ (ECMA-262: newline inside block comment counts as LineTerminator!)
    if (ch === "/" && src[i + 1] === "*") {
      i += 2;
      let commentHasNl = false;
      while (i < len && !(src[i] === "*" && src[i + 1] === "/")) {
        if (isJsLineTerminator(src[i])) commentHasNl = true;
        i++;
      }
      if (i >= len) {
        throw new Error("[minify-bundle] Unterminated JS block comment");
      }
      i += 2;
      if (commentHasNl) hadNewline = true;
      else hadSpace = true;
      continue;
    }

    // 4. Single or double quoted string literals
    if (ch === "'" || ch === '"') {
      const quote = ch;
      let raw = quote;
      i++;
      let closed = false;
      while (i < len) {
        const c = src[i];
        if (c === "\\") {
          raw += c;
          i++;
          if (i < len) {
            if (src[i] === "\r" && src[i + 1] === "\n") {
              raw += "\r\n";
              i += 2;
            } else {
              raw += src[i];
              i++;
            }
          }
          continue;
        }
        if (c === "\n" || c === "\r") {
          throw new Error("[minify-bundle] Unterminated JS string literal");
        }
        raw += c;
        i++;
        if (c === quote) {
          closed = true;
          break;
        }
      }
      if (!closed) {
        throw new Error("[minify-bundle] Unterminated JS string literal at EOF");
      }
      pushToken({ type: "string", value: raw });
      continue;
    }

    // 5. Template literal start `` ` ``
    if (ch === "`") {
      const span = scanTemplateSpan(src, i + 1, "`");
      i = span.nextIdx;
      if (span.hasSub) {
        templateBraceStack.push(0);
        pushToken({ type: "template_head", value: span.raw });
      } else {
        pushToken({ type: "template_no_sub", value: span.raw });
      }
      continue;
    }

    // 6. Closing `}` that terminates an active `${ ... }` template substitution
    if (
      ch === "}" &&
      templateBraceStack.length > 0 &&
      templateBraceStack[templateBraceStack.length - 1] === 0
    ) {
      templateBraceStack.pop();
      const span = scanTemplateSpan(src, i + 1, "}");
      i = span.nextIdx;
      if (span.hasSub) {
        templateBraceStack.push(0);
        pushToken({ type: "template_middle", value: span.raw });
      } else {
        pushToken({ type: "template_tail", value: span.raw });
      }
      continue;
    }

    // 7. RegExp literal `/pattern/flags` vs division `/` or `/=`
    if (ch === "/") {
      if (canStartRegExp(prevToken)) {
        let raw = "/";
        i++;
        let inCharClass = false;
        let closed = false;
        while (i < len) {
          const c = src[i];
          if (isJsLineTerminator(c)) {
            throw new Error("[minify-bundle] Unterminated JS RegExp literal");
          }
          if (c === "\\") {
            raw += c;
            i++;
            if (i >= len || isJsLineTerminator(src[i])) {
              throw new Error("[minify-bundle] Invalid escape at end of JS RegExp literal");
            }
            raw += src[i];
            i++;
            continue;
          }
          if (c === "[") {
            inCharClass = true;
            raw += c;
            i++;
            continue;
          }
          if (c === "]") {
            inCharClass = false;
            raw += c;
            i++;
            continue;
          }
          if (c === "/" && !inCharClass) {
            raw += "/";
            i++;
            closed = true;
            break;
          }
          raw += c;
          i++;
        }
        if (!closed) {
          throw new Error("[minify-bundle] Unterminated JS RegExp literal at EOF");
        }
        while (i < len && ((src[i] >= "a" && src[i] <= "z") || (src[i] >= "A" && src[i] <= "Z"))) {
          raw += src[i];
          i++;
        }
        pushToken({ type: "regex", value: raw });
        continue;
      }
    }

    // 8. Numeric literals (`123`, `0xff`, `0b101`, `0o77`, `.25`, `1e-5`, `1_000n`)
    if (isAsciiDigit(ch) || (ch === "." && isAsciiDigit(src[i + 1]))) {
      const start = i;
      if (ch === "0" && (src[i + 1] === "x" || src[i + 1] === "X")) {
        i += 2;
        while (i < len && (isHexDigit(src[i]) || src[i] === "_")) i++;
      } else if (ch === "0" && (src[i + 1] === "b" || src[i + 1] === "B")) {
        i += 2;
        while (i < len && (src[i] === "0" || src[i] === "1" || src[i] === "_")) i++;
      } else if (ch === "0" && (src[i + 1] === "o" || src[i + 1] === "O")) {
        i += 2;
        while (i < len && ((src[i] >= "0" && src[i] <= "7") || src[i] === "_")) i++;
      } else {
        while (i < len && (isAsciiDigit(src[i]) || src[i] === "_")) i++;
        if (src[i] === ".") {
          i++;
          while (i < len && (isAsciiDigit(src[i]) || src[i] === "_")) i++;
        }
        if (src[i] === "e" || src[i] === "E") {
          i++;
          if (src[i] === "+" || src[i] === "-") i++;
          while (i < len && (isAsciiDigit(src[i]) || src[i] === "_")) i++;
        }
      }
      if (src[i] === "n") i++;
      pushToken({ type: "number", value: src.slice(start, i) });
      continue;
    }

    // 9. Identifiers & keywords (including private `#ident` and `\uXXXX` escapes)
    if (isJsIdentStart(ch)) {
      const start = i;
      i++;
      while (i < len) {
        if (src[i] === "\\") {
          i += 2;
          continue;
        }
        if (isJsIdentPart(src[i])) {
          i++;
          continue;
        }
        break;
      }
      const val = src.slice(start, i);
      const isPropertyName =
        prevToken &&
        prevToken.type === "punct" &&
        (prevToken.value === "." || prevToken.value === "?.");
      const type = !isPropertyName && JS_KEYWORDS.has(val) ? "keyword" : "ident";
      pushToken({ type, value: val });
      continue;
    }

    // 10. Optional chaining `?.` (ECMA-262: lookahead must NOT be DecimalDigit)
    if (ch === "?" && src[i + 1] === "." && !isAsciiDigit(src[i + 2])) {
      i += 2;
      pushToken({ type: "punct", value: "?." });
      continue;
    }

    // 11. Multi-character punctuators
    let matchedPunct = "";
    for (const p of PUNCTUATORS_SORTED) {
      if (src.startsWith(p, i)) {
        matchedPunct = p;
        break;
      }
    }
    if (matchedPunct) {
      i += matchedPunct.length;
      pushToken({ type: "punct", value: matchedPunct });
      continue;
    }

    // 12. Single-character punctuators & bracket stack tracking
    if (ch === "(") {
      const isControlHeader = Boolean(
        prevToken &&
          prevToken.type === "keyword" &&
          (CONTROL_PAREN_KEYWORDS.has(prevToken.value) ||
            (prevToken.value === "await" &&
              prevPrevToken &&
              prevPrevToken.type === "keyword" &&
              prevPrevToken.value === "for"))
      );
      parenStack.push({ isControlHeader });
      i++;
      pushToken({ type: "punct", value: "(" });
      continue;
    }

    if (ch === ")") {
      const entry = parenStack.pop();
      i++;
      pushToken({
        type: "punct",
        value: ")",
        afterControlHeader: Boolean(entry && entry.isControlHeader),
      });
      continue;
    }

    if (ch === "{") {
      if (templateBraceStack.length > 0) {
        templateBraceStack[templateBraceStack.length - 1]++;
      }
      const isExprBrace = Boolean(
        prevToken &&
          (prevToken.type === "template_head" ||
            prevToken.type === "template_middle" ||
            (prevToken.type === "punct" && EXPR_BRACE_PRECEDING_PUNCTS.has(prevToken.value)) ||
            (prevToken.type === "keyword" && EXPR_BRACE_PRECEDING_KEYWORDS.has(prevToken.value)))
      );
      braceStack.push({ isExprBrace });
      i++;
      pushToken({ type: "punct", value: "{" });
      continue;
    }

    if (ch === "}") {
      if (templateBraceStack.length > 0) {
        templateBraceStack[templateBraceStack.length - 1]--;
      }
      const entry = braceStack.pop();
      i++;
      pushToken({
        type: "punct",
        value: "}",
        isExprBrace: Boolean(entry && entry.isExprBrace),
      });
      continue;
    }

    i++;
    pushToken({ type: "punct", value: ch });
  }

  return tokens;
}

// Tokens after which a newline can NEVER trigger ASI
const SAFE_NL_AFTER_PUNCTS = new Set([
  "{",
  "(",
  "[",
  ",",
  ";",
  "?",
  ":",
  ".",
  "?.",
  "=>",
  "...",
  "=",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "**=",
  "<<=",
  ">>=",
  ">>>=",
  "&=",
  "^=",
  "|=",
  "&&=",
  "||=",
  "??=",
  "==",
  "===",
  "!=",
  "!==",
  "<",
  "<=",
  ">",
  ">=",
  "+",
  "-",
  "*",
  "/",
  "%",
  "**",
  "<<",
  ">>",
  ">>>",
  "&",
  "|",
  "^",
  "!",
  "~",
  "&&",
  "||",
  "??",
]);

const SAFE_NL_AFTER_KEYWORDS = new Set([
  "case",
  "class",
  "const",
  "delete",
  "do",
  "else",
  "finally",
  "in",
  "instanceof",
  "new",
  "switch",
  "try",
  "typeof",
  "var",
  "void",
]);

const ASI_RESTRICTED_PREV_KEYWORDS = new Set([
  "async",
  "await",
  "break",
  "continue",
  "return",
  "throw",
  "yield",
]);

// Tokens before which a newline can be folded (provided prev is not an ASI-restricted keyword)
const SAFE_NL_BEFORE_PUNCTS = new Set([
  "}",
  ")",
  "]",
  ",",
  ";",
  "?",
  ":",
  ".",
  "?.",
  "=>",
  "=",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "**=",
  "<<=",
  ">>=",
  ">>>=",
  "&=",
  "^=",
  "|=",
  "&&=",
  "||=",
  "??=",
  "==",
  "===",
  "!=",
  "!==",
  "<=",
  ">=",
  "*",
  "%",
  "**",
  "<<",
  ">>",
  ">>>",
  "&",
  "|",
  "^",
  "&&",
  "||",
  "??",
]);

function canFoldNewline(prev, curr) {
  if (!prev) return true;

  // Never fold newline before `++` or `--` (ECMA-262 `[no LineTerminator here] ++/--`)
  if (curr.type === "punct" && (curr.value === "++" || curr.value === "--")) {
    if (prev.type === "punct" && SAFE_NL_AFTER_PUNCTS.has(prev.value)) {
      return true;
    }
    return false;
  }

  if (prev.type === "template_head" || prev.type === "template_middle") {
    return true;
  }
  if (prev.type === "punct" && SAFE_NL_AFTER_PUNCTS.has(prev.value)) {
    return true;
  }
  if (prev.type === "keyword" && SAFE_NL_AFTER_KEYWORDS.has(prev.value)) {
    return true;
  }

  if (prev.type === "keyword" && ASI_RESTRICTED_PREV_KEYWORDS.has(prev.value)) {
    return false;
  }

  if (curr.type === "template_middle" || curr.type === "template_tail") {
    return true;
  }
  if (curr.type === "punct" && SAFE_NL_BEFORE_PUNCTS.has(curr.value)) {
    return true;
  }

  return false;
}

function needsSpaceBetween(prev, curr) {
  if (!prev) return false;
  const last = prev.value[prev.value.length - 1];
  const first = curr.value[0];

  // Adjacent identifier / keyword / number / regex-flag characters must stay separated
  if (isWordBoundaryChar(last) && isWordBoundaryChar(first)) {
    return true;
  }

  // Regex literal followed by keyword/identifier (e.g. `/x/ instanceof RegExp`) must stay separated
  if (prev.type === "regex" && isWordBoundaryChar(first)) {
    return true;
  }

  // `1 .toString()` must not become `1.toString()`
  if (prev.type === "number" && first === ".") {
    return true;
  }

  // Prevent adjacent operator fusion (`a + +b`, `a - -b`, `1 / /re/`, `a < !--b`, `a-- > b`, etc.)
  if (last === "+" && (first === "+" || first === "=")) return true;
  if (last === "-" && (first === "-" || first === "=" || (prev.value === "--" && first === ">"))) {
    return true;
  }
  if (last === "/" && (first === "/" || first === "*" || first === "=")) return true;
  if (last === "*" && (first === "*" || first === "=" || first === "/")) return true;
  if (last === "<" && (first === "<" || first === "=" || first === "!")) return true;
  if (last === ">" && (first === ">" || first === "=")) return true;
  if (last === "=" && (first === "=" || first === ">")) return true;
  if (last === "!" && first === "=") return true;
  if (last === "&" && (first === "&" || first === "=")) return true;
  if (last === "|" && (first === "|" || first === "=")) return true;
  if (last === "?" && (first === "?" || first === "." || first === "=")) return true;

  return false;
}

export function verifyJsSyntax(code, label = "minified.js") {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pinn-js-check-"));
  const ext = String(label).endsWith(".mjs") ? ".mjs" : ".js";
  const tmpFile = path.join(tmpDir, `syntax-check${ext}`);
  try {
    fs.writeFileSync(tmpFile, String(code ?? ""), "utf8");
    execFileSync(process.execPath, ["--check", tmpFile], { stdio: "pipe" });
  } catch (err) {
    const detail = err && err.stderr ? err.stderr.toString("utf8").trim() : String(err);
    throw new Error(`[minify-bundle] V8 syntax check failed for ${label}: ${detail}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function minifyJsBody(js, label = "inline.js") {
  const tokens = tokenizeJs(js);
  const chunks = [];
  let prev = null;

  for (const tok of tokens) {
    if (prev) {
      if (tok.hadNewline && !canFoldNewline(prev, tok)) {
        chunks.push("\n");
      } else if (needsSpaceBetween(prev, tok)) {
        chunks.push(" ");
      }
    }
    chunks.push(tok.value);
    prev = tok;
  }

  const out = chunks.join("");
  verifyJsSyntax(out, label);
  return out;
}

export function minifyJs(js, { banner = true, label = "minified.js" } = {}) {
  const body = minifyJsBody(js, label);
  if (!banner) return body;
  return body ? `${SPDX_BANNER}\n${body}` : SPDX_BANNER;
}

/* ============================================================================
 * 3. Multi-File CSS & JS Deterministic Bundlers
 * ========================================================================== */

export function bundleCss(filePaths) {
  if (!Array.isArray(filePaths) || filePaths.length === 0) {
    throw new Error("[minify-bundle] bundleCss requires a non-empty array of file paths");
  }
  const parts = [];
  for (const fp of filePaths) {
    const raw = fs.readFileSync(fp, "utf8");
    const min = minifyCssBody(raw);
    if (min) parts.push(min);
  }
  return `${SPDX_BANNER}\n${parts.join("\n")}\n`;
}

export function bundleJs(filePaths, { label = "bundle.min.js" } = {}) {
  if (!Array.isArray(filePaths) || filePaths.length === 0) {
    throw new Error("[minify-bundle] bundleJs requires a non-empty array of file paths");
  }
  const parts = [];
  for (const fp of filePaths) {
    const raw = fs.readFileSync(fp, "utf8");
    const min = minifyJsBody(raw, path.basename(fp)).replace(/;+\s*$/, "");
    if (min) parts.push(`${min};`);
  }
  const bundled = `${SPDX_BANNER}\n${parts.join("\n")}\n`;
  verifyJsSyntax(bundled, label);
  return bundled;
}
