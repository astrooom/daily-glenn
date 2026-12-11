#!/usr/bin/env node
// Re-sync Figma tokens into web/src/styles/tokens.css (SPEC §9).
//
// 1. Ask an agent with the Figma MCP to run get_variable_defs on fileKey HhLunOncHuBKVqn2hiCyQb,
//    node 538:89 (token board), plus 538:79 (radius/paper) and 538:52 (radius/control), and save
//    the merged result as JSON: { "Color/Paper": "#F8F5EB", "Daily Glenn/Body": "Font(...)", ... }
// 2. node tools/sync-tokens.mjs figma-vars.json        (add --dry-run to print instead of writing)
//
// Only the block between FIGMA:BEGIN and FIGMA:END is rewritten; the OURS section is kept.
import { readFileSync, writeFileSync } from "node:fs";

const [file, flag] = process.argv.slice(2);
if (!file) { console.error("usage: sync-tokens.mjs <figma-vars.json> [--dry-run]"); process.exit(2); }
const vars = JSON.parse(readFileSync(file, "utf8"));
const CSS = new URL("../web/src/styles/tokens.css", import.meta.url);

// Figma names whose CSS name differs from the plain slug.
const ALIAS = { "paper-stack": "paper" };
const slug = (s) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const fields = (v) => Object.fromEntries([...v.matchAll(/(\w+):\s*("[^"]*"|\([^)]*\)|[^,)]+)/g)].map(([, k, x]) => [k, x.replace(/^"|"$/g, "").trim()]));
const hex = (h) => h.toLowerCase();
const r4 = (n) => +n.toFixed(4);

const colors = [], types = [], other = [];
for (const [name, raw] of Object.entries(vars)) {
  const value = String(raw).trim();
  const [group, ...rest] = name.split("/");
  const base = slug(rest.join("-") || group);
  const key = ALIAS[base] ?? base;
  if (/^#[0-9a-f]{6,8}$/i.test(value)) colors.push(`  --color-${key}: ${hex(value)};`);
  else if (value.startsWith("Font(")) {
    const f = fields(value.slice(5, -1)), size = +f.size, line = +f.lineHeight;
    types.push([
      `  --type-${key}-family: "${f.family}";`,
      `  --type-${key}-weight: ${f.weight};`,
      `  --type-${key}-size: ${r4(size / 16)}rem;`.padEnd(37) + `/* ${size}px */`,
      `  --type-${key}-line: ${r4(line / size)};`.padEnd(37) + `/* ${line}/${size} */`,
    ].join("\n"));
  } else if (value.startsWith("Effect(")) {
    const f = fields(value.slice(7, -1));
    const [x, y] = f.offset.replace(/[()]/g, "").split(",").map((n) => n.trim());
    other.push(`  --shadow-${key}: ${x}${x === "0" ? "" : "px"} ${y}px ${f.radius}px ${f.spread ?? 0} ${hex(f.color)};`);
  } else if (/^-?\d+(\.\d+)?$/.test(value)) other.push(`  --${slug(group)}-${key}: ${value}px;`);
  else console.warn(`skipped ${name}: ${value}`);
}

const block = [":root {", ...colors, "", types.join("\n\n"), "", ...other, "}"].join("\n");
const css = readFileSync(CSS, "utf8");
const re = /(\/\* === FIGMA:BEGIN[^\n]*\n)[\s\S]*?(\n\/\* === FIGMA:END === \*\/)/;
if (!re.test(css)) { console.error("FIGMA:BEGIN/END markers not found"); process.exit(1); }
const out = css.replace(re, `$1${block}$2`);
if (flag === "--dry-run") console.log(block);
else { writeFileSync(CSS, out); console.log(`tokens.css: ${colors.length} colours, ${types.length} type styles, ${other.length} other`); }
