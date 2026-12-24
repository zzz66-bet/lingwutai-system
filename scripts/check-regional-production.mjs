import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:net";
import { once } from "node:events";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const fixture=mkdtempSync(resolve("tmp","production-regions-"));
const path=resolve(fixture,"main.sqlite");
const ledger=new DatabaseSync(path);
ledger.exec("PRAGMA foreign_keys=ON; CREATE TABLE local_schema_migrations(name TEXT PRIMARY KEY)");
for (const name of readdirSync("drizzle").filter(name=>/^\d{4}_.+\.sql$/.test(name)).sort()) {
  ledger.exec(readFileSync(resolve("drizzle",name),"utf8"));
  ledger.prepare("INSERT INTO local_schema_migrations(name) VALUES (?)").run(name);
}
ledger.exec(`UPDATE directory_sync SET synced_at=CURRENT_TIMESTAMP,whole_company=1,full_synced_at=CURRENT_TIMESTAMP;
  INSERT INTO directory_departments(id,name,depth,sort_order) VALUES ('1','测试部门',0,0);
  INSERT INTO categories(id,name,code,employee_visible,warehouse_id) VALUES (10,'厦门测试物品','office',1,1);
  INSERT INTO subcategories(id,category_id,name,code,warehouse_id) VALUES (10,10,'文具','stationery',1);
  INSERT INTO items(id,subcategory_id,name,sku,unit,stock,warehouse_id,storage_warehouse_id)
    VALUES (10,10,'厦门测试签字笔','XM-ONLY','支',5,1,1);`);
const people={owner:{role:"admin",address:"厦门市"},xm:{role:"employee",address:"厦门市"},
  cd:{role:"employee",address:"成都市"},bj:{role:"employee",address:"北京市"},unknown:{role:"employee",address:""}};
for (const [id,{role,address}] of Object.entries(people)) {
  ledger.prepare("INSERT INTO directory_members(user_id,name,hired_at,work_place) VALUES (?,?,?,?)").run(id,id,Date.now(),address);
  ledger.prepare(`INSERT INTO users(user_id,name,role,department_id,department_name,hired_at,hired_synced_at,work_place)
    VALUES (?,?,?,'1','测试部门',?,?,?)`).run(id,id,role,Date.now(),Date.now(),address);
}
ledger.exec("INSERT INTO app_admins(user_id) VALUES ('owner'); INSERT INTO regional_system_owner(id,user_id) VALUES (1,'owner');");
ledger.exec("UPDATE users SET work_place='' WHERE user_id='cd'; UPDATE users SET work_place='厦门市' WHERE user_id='bj'");
ledger.close();
const socket=createServer();
socket.listen(0,"127.0.0.1");
await once(socket,"listening");
const port=socket.address().port;
await new Promise(resolveClose=>socket.close(resolveClose));
const secret="production-routing-check-only-not-a-real-secret";
const child=spawn(process.execPath,["--no-warnings","scripts/production.mjs"],{
  env:{...process.env,DATABASE_PATH:path,PORT:String(port),PUBLIC_BASE_URL:"https://regional-routing.test/",
    DINGTALK_CLIENT_ID:"test",DINGTALK_CLIENT_SECRET:"test",SESSION_SECRET:secret},
  stdio:["ignore","pipe","inherit"],
});
function session(id) {
  const body=Buffer.from(JSON.stringify({user:{id,name:id,departmentId:"1",department:"测试部门",
    role:people[id].role,source:"dingtalk"},exp:Date.now()+60000})).toString("base64url");
  return "lw_session="+body+"."+createHmac("sha256",secret).update(body).digest("base64url");
}
async function call(path,id,status=200,data,agent="DingTalk desktop") {
  const response=await fetch(`http://127.0.0.1:${port}`+path,{redirect:"manual",
    headers:{...(id?{cookie:session(id)}:{}),"user-agent":agent,"content-type":"application/json"},
    ...(data?{method:"POST",body:JSON.stringify(data)}:{})});
  assert.equal(response.status,status,path+" "+await response.clone().text());
  return status===302?response:response.json();
}
try {
  await Promise.race([once(child.stdout,"data"),once(child,"exit").then(()=>{throw new Error("Production test server exited");})]);
  assert.equal((await call("/api/session")).authenticated,false);
  assert.equal((await call("/api/session","owner")).user.owner,true);
  assert.deepEqual((await call("/api/session","owner")).regional.choices.map(row=>row.id),["xiamen","chengdu","beijing"]);
  assert.equal((await call("/api/session","cd")).regional.region,"chengdu");
  assert.equal((await call("/api/session","bj")).user.role,"employee");
  assert.equal((await call("/api/session","bj")).regional.region,"beijing");
  assert.equal((await call("/api/session","unknown")).regional.scanOnly,true);
  await call("/api/desktop-claims?category=office","unknown",403);
  const direct="/api/desktop-claims?category=office&warehouse=1";
  for (const agent of ["DingTalk Android","iPhone Mobile DingTalk"]) {
    assert.equal((await call(direct,"xm",200,null,agent)).stock.find(row=>row.item_id===10).quantity,5);
    await call(direct,"unknown",403,null,agent);
    await call(direct+"&region=xiamen","cd",403,null,agent);
  }
  await call(direct,"xm",403,null,"Mobile Safari");
  await call("/api/bootstrap?region=xiamen","cd",403);
  await call("/api/onboarding-kit?region=beijing","bj",403);
  await call("/api/member-access?region=chengdu","owner",403,{userId:"bj",permissions:["inventory"]});
  assert.equal((await call("/api/bootstrap?region=xiamen","owner")).inventory.length,1);
  assert.equal((await call("/api/bootstrap?region=beijing","owner")).inventory.length,0);
  assert.equal((await call("/api/bootstrap?region=chengdu","owner")).inventory.length,0);
  assert.equal((await call("/api/onboarding-kit?region=beijing","owner")).configured,false);
  assert.equal((await call("/api/onboarding-kit?region=beijing","owner")).autoPush,false);
  await call("/api/onboarding-kit?region=xiamen","owner",200,{userId:"unknown",assignment:"beijing"});
  assert.equal((await call("/api/session","unknown")).regional.region,"beijing");
  const oauth=await call("/api/auth/dingtalk/start?category=office&region=chengdu",null,302);
  const state=oauth.headers.get("set-cookie").split("lw_oauth=")[1].split(".")[0];
  assert.equal(JSON.parse(Buffer.from(state,"base64url")).next,"/?category=office&region=chengdu");
  assert.ok((await call("/api/member-access?region=chengdu","owner")).rows.every(row=>["cd","owner"].includes(row.user_id)));
  console.log("正式入口验收通过，三地文件隔离、管理员范围、扫码兜底和钉钉回跳正常");
} finally {
  child.kill();
  await once(child,"exit");
}
