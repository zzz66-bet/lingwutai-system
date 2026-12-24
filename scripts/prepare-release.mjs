import { createHash } from "node:crypto";
import { copyFileSync,mkdirSync,readFileSync,readdirSync,writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root=resolve(import.meta.dirname,"..");
const previous=Number(process.argv[2]);
const html=readFileSync(resolve(root,"client/index.html"),"utf8");
const version=Number(html.match(/\/assets\/app\.js\?v=(\d+)/)?.[1]);
if (!Number.isSafeInteger(previous) || previous<1 || !Number.isSafeInteger(version) ||
    version<=previous || !html.includes(`/assets/app.css?v=${version}`)) {
  throw new Error("Pass the currently deployed numeric version and use a higher matching JS/CSS version");
}
const stage=resolve(root,"dist","release");
const files=[
  "dist/server/index.js",
  "dist/server/assets.js",
  "scripts/production.mjs",
  ...readdirSync(resolve(root,"drizzle")).filter(file=>/^\d{4}_.+\.sql$/.test(file)).sort().map(file=>"drizzle/"+file),
];
const entries=files.map(path=>{
  const destination=resolve(stage,path);
  mkdirSync(resolve(destination,".."),{recursive:true});
  copyFileSync(resolve(root,path),destination);
  const sha256=createHash("sha256").update(readFileSync(destination)).digest("hex");
  return {path,sha256};
});
copyFileSync(resolve(root,"scripts/publish-release.ps1"),resolve(stage,"publish-release.ps1"));
writeFileSync(resolve(stage,"release.json"),JSON.stringify({version,previous,files:entries},null,2)+"\n");
console.log(`Release ${version} prepared at ${stage}`);
