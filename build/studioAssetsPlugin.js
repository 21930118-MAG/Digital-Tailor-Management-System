import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const moduleName = "virtual:studio-images";

function dataUrl(file, mime) {
  return `data:${mime};base64,${readFileSync(file).toString("base64")}`;
}

// Keep readable /images/... values in seed records and management forms.
// Only the portable build replaces their displayed images with embedded bytes.
export function studioAssetsPlugin(portable) {
  return {
    name: "studio-assets",
    resolveId(id) {
      if (id === moduleName) return "\0" + moduleName;
    },
    load(id) {
      if (id !== "\0" + moduleName) return;
      const images = {};
      if (portable) {
        const directory = path.join(projectRoot, "public/images");
        for (const name of readdirSync(directory).sort()) {
          if (/\.jpg$/i.test(name))
            images["/images/" + name] = dataUrl(
              path.join(directory, name),
              "image/jpeg",
            );
        }
      }
      return `export default ${JSON.stringify(images)};`;
    },
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        if (!portable) return html;
        return html.replace(
          'href="/favicon.svg"',
          `href="${dataUrl(path.join(projectRoot, "public/favicon.svg"), "image/svg+xml")}"`,
        );
      },
    },
  };
}
