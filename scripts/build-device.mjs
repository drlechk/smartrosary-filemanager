import { build } from "vite";
import { gzipSync } from "node:zlib";
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";
const target = process.argv[2] || "dist-device/index.html.gz";
const result = await build({
  configFile: false,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  logLevel: "error",
  build: {
    copyPublicDir: false,
    write: false,
    lib: { entry: "embedded/main.ts", name: "FileManager", formats: ["iife"] },
  },
});
const [{ output }] = [result].flat();
if (output.length !== 1 || output[0].type !== "chunk")
  throw Error("Expected one offline script");
const font = readFileSync("public/design/manrope.woff2").toString("base64");
const css =
  readFileSync("embedded/style.css", "utf8") +
  readFileSync("public/design/theme.css", "utf8").replace(
    "manrope.woff2",
    "data:font/woff2;base64," + font,
  ) +
  readFileSync("src/masthead.css", "utf8");
const logo = readFileSync("public/favicon.svg").toString("base64");
const page =
  '<!doctype html><html data-site="filemanager"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Smart Rosary · File Manager</title><style>' +
  css +
  '</style><body><header class="sr-mast"><a class="sr-home" target="_blank" rel="noopener noreferrer" aria-label="Smart Rosary · File Manager"><img alt="" src="data:image/svg+xml;base64,' +
  logo +
  '"><span class="sr-wordmark">Smart Rosary<span>File Manager</span></span></a><div class="sr-tools"><button id="sr-mode"></button><select class="sr-language"></select></div></header><main><section></section><progress hidden></progress><p role="status"></p></main><script>' +
  output[0].code.replace(/<\/script/gi, "<\\/script") +
  "</script></body></html>";
const gz = gzipSync(page, { level: 9 });
if (gz.length > 65000) throw Error("Offline page too large");
mkdirSync(dirname(target), { recursive: true });
if (!existsSync(target) || !readFileSync(target).equals(gz))
  writeFileSync(target, gz);
console.log("File Manager: " + gz.length + " bytes gzip");

const portal = readFileSync("embedded/portal.html", "utf8")
  .replace("LOGO_DATA", logo)
  .replace("<!--LANDSCAPE-->", () =>
    readFileSync("public/design/night.svg", "utf8"),
  );
const welcome = gzipSync(portal, { level: 9 });
const file = dirname(target) + "/portal.html.gz";
if (welcome.length > 32000) throw Error("Portal too large");
if (!existsSync(file) || !readFileSync(file).equals(welcome))
  writeFileSync(file, welcome);
console.log("Smart Rosary portal: " + welcome.length + " bytes gzip");
