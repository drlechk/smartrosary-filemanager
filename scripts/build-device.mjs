import react from "@vitejs/plugin-react";
import { build } from "vite";
import { gzipSync } from "node:zlib";
import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";
const target = process.argv[2] || "dist-device/index.html.gz";
const result = await build({
  configFile: false,
  mode: "device",
  plugins: [react()],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  logLevel: "error",
  build: {
    copyPublicDir: false,
    write: false,
    lib: { entry: "src/main.tsx", name: "FileManager", formats: ["iife"] },
  },
});
const [{ output }] = [result].flat();
const script = output.find((o) => o.type === "chunk");
const styles = output.find(
  (o) => o.type === "asset" && o.fileName.endsWith(".css"),
);
if (output.length !== 2 || !script || !styles)
  throw Error("Expected one offline script and stylesheet");
const read = (path) => readFileSync(path, "utf8");
const base64 = (path) => readFileSync(path).toString("base64");
const logo = base64("public/favicon.svg");
const css = [styles.source, read("embedded/style.css")].join("\n");
const widths = process.argv[3] ? [Number(process.argv[3])] : [368, 448];
if (!widths.every((w) => w === 368 || w === 448))
  throw Error("Unsupported panel");
const frames = widths
  .map(
    (w) =>
      `<script type="application/octet-stream" id="frame-${w}">${base64("public/design/" + w + "x" + (816 - w) + ".rgb565")}</script>`,
  )
  .join("");
const notices = ["public/THIRD-PARTY.txt", "public/design/Manrope-LICENSE.txt"]
  .map(read)
  .join("\n");
const page = read("index.html")
  .replace(
    "</head>",
    () => "<!--\n" + notices.replaceAll("-->", "-- >") + "\n--></head>",
  )
  .replaceAll(
    /<link rel="stylesheet" href="(\/design\/[^"]+)">/g,
    (_, path) => "<style>" + read("public" + path) + "</style>",
  )
  .replace(
    '<script type="module" src="/src/main.tsx"></script>',
    () =>
      "<style>" +
      css +
      "</style>" +
      frames +
      "<script>" +
      script.code.replace(/<\/script/gi, "<\\/script") +
      "</script>",
  )
  .replaceAll(/\.?\/favicon\.svg/g, "data:image/svg+xml;base64," + logo)
  .replaceAll(
    "manrope.woff2",
    "data:font/woff2;base64," + base64("public/design/manrope.woff2"),
  )
  .replaceAll(
    /\/design\/(sky|night)\.svg/g,
    (_, name) =>
      "data:image/svg+xml;base64," + base64("public/design/" + name + ".svg"),
  );
const gz = gzipSync(page, { level: 9 });
if (gz.length > 384 * 1024) throw Error("Offline page too large");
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
