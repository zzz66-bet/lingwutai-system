import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");
rmSync(resolve(dist, "server"), { recursive: true, force: true });
rmSync(resolve(dist, ".openai"), { recursive: true, force: true });
mkdirSync(resolve(dist, "server"), { recursive: true });
mkdirSync(resolve(dist, ".openai"), { recursive: true });

const html = readFileSync(resolve(root, "client/index.html"), "utf8");
const css = readFileSync(resolve(root, "client/styles.css"), "utf8");
const js = readFileSync(resolve(root, "client/app.js"), "utf8");
const qrjs = `${readFileSync(resolve(root, "node_modules/qrcode-generator/qrcode.js"), "utf8")}\nwindow.qrcode=qrcode;\n`;
const exceljs = readFileSync(resolve(root,"node_modules/exceljs/dist/exceljs.min.js"),"utf8");
writeFileSync(
  resolve(dist, "server/assets.js"),
  `export const HTML=${JSON.stringify(html)};\nexport const CSS=${JSON.stringify(css)};\nexport const JS=${JSON.stringify(js)};\nexport const QRJS=${JSON.stringify(qrjs)};\nexport const EXCELJS=${JSON.stringify(exceljs)};\n`,
);
cpSync(resolve(root, "worker/index.js"), resolve(dist, "server/index.js"));
cpSync(resolve(root, ".openai/hosting.json"), resolve(dist, ".openai/hosting.json"));
console.log(`Built ${dist}`);

