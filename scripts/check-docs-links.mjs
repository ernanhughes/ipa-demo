/**
 * Validate relative Markdown links in the README and docs/.
 *
 * External URLs are listed but not fetched (no network requirement).
 */

import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const files = [path.join(root, "README.md")]
for (const entry of fs.readdirSync(path.join(root, "docs"), { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith(".md")) files.push(path.join(root, "docs", entry.name));
}

const linkPattern = /\[[^\]]+\]\(([^)\s]+)\)/g;
const broken = [];
let checked = 0;
let external = 0;
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  for (const match of text.matchAll(linkPattern)) {
    const target = match[1];
    if (/^(https?:|mailto:|#|\/)/.test(target)) {
      if (/^https?:\//.test(target)) external += 1;
      continue;
    }
    const withoutAnchor = target.split("#")[0];
    if (!withoutAnchor) continue;
    checked += 1;
    const resolved = path.resolve(path.dirname(file), withoutAnchor);
    if (!fs.existsSync(resolved)) {
      broken.push({ file: path.relative(root, file), target });
    }
  }
}
const report = {
  files: files.length,
  relativeLinksChecked: checked,
  externalLinksNotFetched: external,
  broken,
  ok: broken.length === 0,
};
console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exit(1);
