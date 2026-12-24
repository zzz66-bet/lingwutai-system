import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const required = [
  "dist/server/index.js",
  "dist/server/assets.js",
  "dist/.openai/hosting.json",
];
for (const file of required) {
  if (!existsSync(resolve(root, file))) throw new Error(`Missing ${file}`);
}
const manifest = JSON.parse(readFileSync(resolve(root, "dist/.openai/hosting.json"), "utf8"));
if (manifest.static) throw new Error("Worker manifest must not declare static output");
if (manifest.d1 !== "DB") throw new Error("D1 DB binding is required");
console.log("Worker artifact validated");

