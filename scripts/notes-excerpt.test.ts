import assert from "node:assert/strict";
import { test } from "node:test";
import { noteExcerpt, readingMinutes } from "../app/lib/notesShared";

test("noteExcerpt extracts main body prose from full HTML documents without doctype, CSS, or JS", () => {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>OIOSSP UAT Review Comments</title>
  <style>
    :root { --bg: #fff; --fg: #111; }
    body { font-family: sans-serif; color: var(--fg); }
  </style>
  <script>
    const hidden = "should never appear in preview";
  </script>
</head>
<body>
  <nav><a href="#summary">Summary</a> <a href="#bugs">Bugs</a></nav>
  <header class="hero">
    <h1>OIOSSP UAT Review Comments</h1>
  </header>
  <main>
    <h1>OIOSSP UAT Review Comments</h1>
    <p>During user acceptance testing we verified <strong>24</strong> core workflows &amp; role permissions across the portal.</p>
    <p>Several validation rules need tightening before production cutover.</p>
  </main>
  <footer>Internal review &copy; 2026</footer>
  <script>
    console.log("footer script should not leak");
  </script>
</body>
</html>`;

  const preview = noteExcerpt(html, { title: "OIOSSP UAT Review Comments" });
  assert.ok(!preview.includes("DOCTYPE"));
  assert.ok(!preview.includes(":root"));
  assert.ok(!preview.includes("should never appear"));
  assert.ok(!preview.includes("footer script"));
  assert.ok(!preview.includes("Summary Bugs"));
  assert.ok(!preview.startsWith("OIOSSP UAT Review Comments"));
  assert.equal(
    preview,
    "During user acceptance testing we verified 24 core workflows & role permissions across the portal. Several validation rules need tightening before production cutover.",
  );
});

test("noteExcerpt handles HTML fragments, SVGs, pre code blocks, and inline tags", () => {
  const html = `<!-- interactive note -->
<style>.card { padding: 12px; }</style>
<div class="card">
  <svg viewBox="0 0 10 10"><title>Chart icon</title><text>100%</text></svg>
  <h2>Architecture Checklist</h2>
  <p>Run <code>npm run build</code>, then verify <a href="https://example.com">deployment health</a>.</p>
  <pre><code>const debug = true;</code></pre>
  <span>Passed: 12</span><span>Failed: 0</span>
</div>`;

  const preview = noteExcerpt(html);
  assert.ok(!preview.includes(".card"));
  assert.ok(!preview.includes("Chart icon"));
  assert.ok(!preview.includes("const debug"));
  assert.equal(
    preview,
    "Architecture Checklist Run npm run build, then verify deployment health. Passed: 12 Failed: 0",
  );
});

test("noteExcerpt avoids breaking sentences that start with the title word", () => {
  const html = `<main><p>Notes on distributed locking and lease renewal behavior.</p></main>`;
  const preview = noteExcerpt(html, { title: "Notes" });
  assert.equal(preview, "Notes on distributed locking and lease renewal behavior.");
});

test("noteExcerpt strips Markdown syntax and code fences cleanly", () => {
  const md = `# Lifetime Goals

Ask ten people what a good life should contain and you will get ten answers.

\`\`\`ts
const ignored = 123;
\`\`\`

Read [this guide](https://example.com) for well-known examples.`;

  const preview = noteExcerpt(md);
  assert.ok(!preview.includes("ignored"));
  assert.ok(!preview.includes("https://example.com"));
  assert.ok(preview.includes("well-known"));
  assert.ok(preview.startsWith("Lifetime Goals Ask ten people"));
});

test("readingMinutes ignores HTML/CSS/JS boilerplate for HTML notes", () => {
  const css = Array.from({ length: 1000 }, (_, i) => `.c${i}{color:red;}`).join("\n");
  const html = `<!DOCTYPE html><html><head><style>${css}</style></head><body><main><p>Short body text here.</p></main></body></html>`;
  assert.equal(readingMinutes(html), 1);
});
