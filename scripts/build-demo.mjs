import { build } from "vite";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
// Build in memory: the normal dist/ output is never replaced or emptied.
const result = await build({ root, mode: "demo", build: { write: false } });
const outputs = (Array.isArray(result) ? result : [result]).flatMap(
  (bundle) => bundle.output,
);
if (outputs.length !== 1 || outputs[0].fileName !== "index.html") {
  throw new Error("Portable build must contain exactly one HTML asset.");
}
let html = String(outputs[0].source);
if (/<script[^>]+src=|<link[^>]+rel="stylesheet"|@import\s/i.test(html)) {
  throw new Error(
    "An external script or stylesheet remains in the portable output.",
  );
}
const fonts = [
  "@fontsource-variable/dm-sans",
  "@fontsource-variable/manrope",
  "@fontsource/cormorant-garamond",
];
const licenses = await Promise.all(
  fonts.map(
    async (font) =>
      `${font}\n${await fs.readFile(path.join(root, "node_modules", font, "LICENSE"), "utf8")}`,
  ),
);
html = html.replace(
  "</html>",
  `<!-- Embedded Font Licenses\n${licenses.join("\n\n").replaceAll("--", "- -")}\n-->\n</html>`,
);
const output = path.join(root, "presentation", "Digital-Tailor-Demo.html");
await fs.mkdir(path.dirname(output), { recursive: true });
await fs.writeFile(output, html);
console.log(
  `Portable demo: ${output} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB). Copy this one file and double-click it.`,
);
