import { createServer } from "node:http";
import { createHmac, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
import worker, { processDingTalkTodos, processRegionalToolkitAutoPush } from "../dist/server/index.js";

const port = Number(process.env.REGIONAL_PREVIEW_PORT || 4566);
const origin = `http://127.0.0.1:${port}`;
const secret = randomBytes(32).toString("hex");
const regions = new Map([
  ["xiamen", {city:"厦门",name:"厦门分部", office:18, storage:50, keyboards:8, gifts:5}],
  ["chengdu", {city:"成都",name:"成都分部", office:7, storage:25, keyboards:3, gifts:2}],
  ["beijing", {city:"北京",name:"北京分部", office:12, storage:null, keyboards:4, gifts:3}],
]);
const accounts = [
  {id:"owner", name:"总管理员", home:"xiamen"},
  {id:"xm-admin", name:"厦门管理员", home:"xiamen", admin:true},
  {id:"cd-admin", name:"成都管理员", home:"chengdu", admin:true},
  {id:"bj-admin", name:"北京管理员", home:"beijing", admin:true},
  {id:"xm-employee", name:"厦门员工", home:"xiamen"},
  {id:"cd-employee", name:"成都员工", home:"chengdu"},
  {id:"bj-employee", name:"北京员工", home:"beijing"},
  {id:"xm-new", name:"厦门新人", home:"xiamen", newcomer:true},
  {id:"xm-new2", name:"厦门新人小林", home:"xiamen", newcomer:true},
  {id:"xm-hr", name:"厦门人事", home:"xiamen", hr:true},
  {id:"cd-new", name:"成都新人", home:"chengdu", newcomer:true},
  {id:"bj-new", name:"北京新人", home:"beijing", newcomer:true},
  {id:"no-address-new",name:"办公地址待确认的新人",home:"xiamen",newcomer:true,workPlace:""},
  {id:"address-new",name:"按办公地址归北京的新人",home:"xiamen",newcomer:true,workPlace:"北京市朝阳区办公区（演示）"},
];
const officeAssignments=new Map();

function locateOffice(userId) {
  const account=accounts.find(person=>person.id===userId);
  if (!account) return null;
  const address=account.workPlace ?? regions.get(account.home).city+"市办公区（演示）";
  const assigned=officeAssignments.get(userId);
  const matches=[...regions].filter(([,region])=>address.normalize("NFKC").includes(region.city));
  const region=assigned || (matches.length===1 ? matches[0][0] : null);
  return {address,region,name:regions.get(region)?.name,source:assigned?"manual":region?"address":"unknown"};
}
const scopes = ["inventory","claims","review","settings"];
const sessions = new Map();
const migrations = readdirSync(new URL("../drizzle/",import.meta.url))
  .filter(name=>/^\d{4}_.+\.sql$/.test(name)).sort();
const qrClaimPaths = new Set(["/api/claims","/api/claims/category","/api/claims/custom-qr","/api/claims/welcome-kit"]);
const todoPaths = new Set([...qrClaimPaths,"/api/onboarding-invites","/api/onboarding-kit","/api/member-access",
  "/api/onboarding-claim","/api/desktop-claims","/api/desktop-claims/review","/api/desktop-claims/batch-review","/api/toolkit-proxy"]);

function nodeDatabase(sqlite) {
  return {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      const bind = (...args) => ({
        first: () => statement.get(...args) ?? null,
        all: () => ({results:statement.all(...args)}),
        run: () => {
          const result = statement.run(...args);
          return {meta:{changes:result.changes,last_row_id:result.lastInsertRowid}};
        },
      });
      return {bind,...bind()};
    },
    batch(statements) {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map(statement=>statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

for (const [code,region] of regions) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON");
  for (const name of migrations) sqlite.exec(readFileSync(new URL("../drizzle/"+name,import.meta.url),"utf8"));
  sqlite.prepare("UPDATE warehouses SET name='行政办公室',address=? WHERE id=1").run(region.name+"办公区（演示）");
  if (region.storage===null) {
    sqlite.exec("UPDATE warehouses SET active=0 WHERE id=2");
  } else {
    sqlite.prepare("UPDATE warehouses SET name='行政仓库',address=? WHERE id=2").run(region.name+"储存区（演示）");
  }
  sqlite.exec(`INSERT INTO categories(id,name,code,employee_visible,warehouse_id) VALUES
    (1,'办公用品','office',1,1),(2,'办公电脑','computer',1,1),(3,'礼品','gift',1,1);
    INSERT INTO subcategories(id,category_id,name,code,warehouse_id) VALUES
    (1,1,'办公文具','stationery',1),(2,2,'电脑设备','devices',1),(3,3,'日常礼品','gifts',1);`);
  const item = sqlite.prepare("INSERT INTO items(id,subcategory_id,name,sku,unit,stock,safety_stock,warehouse_id,storage_warehouse_id) VALUES (?,?,?,?,?,?,?,1,?)");
  item.run(1,1,"黑色签字笔","OFF-001","支",region.office+(region.storage??0),3,1);
  item.run(2,1,"抽纸 100 抽","KIT-TISSUE","包",30,3,1);
  item.run(3,1,"会议记录本 A5","OFF-002","本",20,3,1);
  item.run(4,2,"键盘","COMP-001","个",region.keyboards,1,1);
  item.run(5,3,"节日礼盒","GFT-001","盒",region.gifts,1,1);
  item.run(6,1,"A4 文件夹","OFF-FOLDER","个",15,1,1);
  item.run(7,1,"工牌挂绳","OFF-LANYARD","条",12,1,1);
  if (region.storage!==null) {
    sqlite.prepare("INSERT INTO warehouse_stock(warehouse_id,item_id,quantity) VALUES (2,1,?)").run(region.storage);
  }
  if (code==="xiamen" && process.env.REGIONAL_PREVIEW_LEGACY_TOOLKIT!=="1") {
    sqlite.exec(`INSERT INTO categories(id,name,code,employee_visible,warehouse_id) VALUES (4,'礼品','wh2-gift',1,2);
      INSERT INTO subcategories(id,category_id,name,code,warehouse_id) VALUES (4,4,'仓库礼品','wh2-gifts',2);
      INSERT INTO items(id,subcategory_id,name,sku,unit,stock,safety_stock,warehouse_id,storage_warehouse_id)
      VALUES (8,4,'仓库纪念礼盒','GFT-002','盒',6,0,2,2);
      INSERT INTO warehouse_stock(warehouse_id,item_id,quantity) VALUES (2,8,6);
      INSERT INTO replenishments(item_id,suggested_quantity,quantity,status,created_by,completed_by_name)
      VALUES (2,5,5,'completed','legacy:dingtalk-snapshot','历史导入');`);
  }
  if (process.env.REGIONAL_PREVIEW_LEGACY_TOOLKIT==="1") sqlite.exec("UPDATE toolkit_push_settings SET proxy_only=0");
  const kit=code==="xiamen" ? {1:1,2:1,3:1} : code==="chengdu" ? {1:2,2:1,3:1,6:1} : {1:1,3:1,6:1,7:1};
  sqlite.prepare(`INSERT INTO claim_qrs(code,name,target,warehouse_id,item_ids,item_quantities,deleted)
    VALUES ('welcome-kit',?,'custom-items',1,?,?,?)`).run(region.city+"入职工具包",
      JSON.stringify(Object.keys(kit).map(Number)),JSON.stringify(kit),Number(code!=="xiamen"));
  if (code==="xiamen") sqlite.exec("UPDATE toolkit_push_settings SET auto_push=1 WHERE id=1");
  sqlite.exec("UPDATE claim_qrs SET warehouse_id=1 WHERE target IN ('office','computer','gift')");
  sqlite.prepare("INSERT INTO directory_departments(id,name,depth,sort_order) VALUES (?,?,0,0)").run(code,region.name);
  sqlite.exec("UPDATE directory_sync SET synced_at=CURRENT_TIMESTAMP,whole_company=1 WHERE id=1");
  for (const account of accounts) {
    const hired = Date.now()-(account.newcomer?2:90)*86400000;
    const department = regions.get(account.home).name;
    sqlite.prepare(`INSERT INTO users(user_id,name,role,department_id,department_name,hired_at,hired_synced_at)
      VALUES (?,?,'employee',?,?,?,?)`).run(account.id,account.name,account.home,department,hired,Date.now());
    if (account.id!=="owner" && (account.home!==code || account.workPlace!==undefined)) continue;
    sqlite.prepare("INSERT INTO directory_members(user_id,name,hired_at,is_admin) VALUES (?,?,?,0)").run(account.id,account.name,hired);
    sqlite.prepare("INSERT INTO directory_memberships(user_id,department_id) VALUES (?,?)").run(account.id,code);
    if (account.admin) sqlite.prepare("INSERT INTO member_access(user_id,permissions,notify_review,updated_by) VALUES (?,?,1,'owner')")
      .run(account.id,JSON.stringify(scopes));
    if (account.hr) sqlite.prepare("INSERT INTO member_access(user_id,permissions,notify_review,updated_by) VALUES (?,'[\"toolkit_proxy\"]',0,'owner')").run(account.id);
  }
  region.sqlite = sqlite;
  region.env = {
    DB:nodeDatabase(sqlite), PRODUCTION_LOCAL:true, SESSION_SECRET:secret,
    PUBLIC_BASE_URL:origin, LOCAL_REGION:code, LOCAL_REGION_NAME:region.name, LINGWU_OWNER_USER_ID:"owner",
    LOCAL_REVIEW_NOTIFICATIONS:[], LOCAL_ONBOARDING_NOTIFICATIONS:[],
    LOCAL_ONBOARDING_LOCATE:locateOffice,
    LOCAL_TOOLKIT_PROXY_MEMBERS() {
      return accounts.filter(person=>(locateOffice(person.id)?.region || person.home)===code).map(person=>person.id);
    },
    LOCAL_ONBOARDING_MEMBERS(actorId) {
      return accounts.filter(person=>{
        const office=locateOffice(person.id);
        return office.region===code || (!office.region && actorId==="owner");
      }).map(person=>person.id);
    },
    LOCAL_ONBOARDING_ASSIGN(userId,assignment) {
      if (!accounts.some(person=>person.id===userId && person.newcomer) ||
        (assignment!==null && !regions.has(assignment))) return false;
      if (assignment===null) officeAssignments.delete(userId);
      else officeAssignments.set(userId,assignment);
      return true;
    },
    LOCAL_REGION_KIT_STATUS(userId,includeClosed=false) {
      let closed=false;
      for (const other of regions.values()) {
        if (other===region || !other.sqlite) continue;
        if (other.sqlite.prepare(`SELECT 1 FROM welcome_kit_redemptions WHERE user_id=? UNION ALL
          SELECT 1 FROM claims WHERE user_id=? AND status IN ('completed','deleted')
          AND (pickup_qr_code='welcome-kit' OR request_key LIKE 'welcome:%') LIMIT 1`).get(userId,userId)) return "received";
        if (other.sqlite.prepare(`SELECT 1 FROM desktop_claim_requests
          WHERE user_id=? AND category_code='welcome-kit' AND status='pending' LIMIT 1`).get(userId)) return "pending";
        if (includeClosed && other.sqlite.prepare(`SELECT 1 FROM desktop_claim_requests
          WHERE user_id=? AND category_code='welcome-kit' LIMIT 1`).get(userId)) closed=true;
      }
      return closed?"history":null;
    },
  };
}

function accessibleRegions(account) {
  return [...regions].filter(([code,{sqlite}]) => account.id==="owner" || code===account.home ||
    sqlite.prepare("SELECT 1 FROM member_access WHERE user_id=? AND json_array_length(permissions)>0").get(account.id));
}

function workerCookie(account) {
  const user = {id:account.id,name:account.name,role:"employee",source:"dingtalk",
    departmentId:account.home,department:regions.get(account.home).name};
  const payload = Buffer.from(JSON.stringify({user,exp:Date.now()+60000})).toString("base64url");
  return "lw_session="+payload+"."+createHmac("sha256",secret).update(payload).digest("base64url");
}

function reply(res,status,data,type="application/json; charset=utf-8") {
  res.writeHead(status,{"content-type":type,"cache-control":"no-store"});
  res.end(type.startsWith("application/json")?JSON.stringify(data):data);
}

const pageShell = (title,body) => `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
  <link rel="stylesheet" href="/assets/app.css"><main class="content regional-preview-page">${body}</main></html>`;
const signInPage = (next) => pageShell("多地区本地预览",`<section class="panel"><h1>领物台 · 多地区本地预览</h1>
  <p>选择演示身份。各分部分别管理自己的演示库存。</p>
  <form method="post" action="/__regional/sign-in"><input type="hidden" name="next" value="${encodeURIComponent(next)}">
  <label class="field">演示身份<select class="input" name="account">${accounts.map(a=>`<option value="${a.id}">${a.name}</option>`).join("")}</select></label>
  <button class="button button-primary">进入领物台</button></form></section>`);

function escapeMarkup(value) {
  return String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}

function safeDestination(encoded,account) {
  try {
    const target = new URL(decodeURIComponent(encoded||""),origin);
    if (target.origin===origin && target.pathname==="/" && (target.searchParams.has("category")||target.searchParams.has("invite"))) return target.pathname+target.search;
  } catch {}
  return "/?region="+account.home;
}

// Split-location approval and redemption requests share a queue so cross-region checks
// see the immediately preceding write in this local preview process.
let requestQueue = Promise.resolve();

function queueRegionalWrite(task) {
  const job=requestQueue.then(task);
  requestQueue=job.catch(()=>{});
  return job;
}

async function refreshToolkitNotifications() {
  for (const {env} of regions.values()) {
    try {
      await processRegionalToolkitAutoPush(env);
    } catch (error) {
      console.error(`${env.LOCAL_REGION} 自动推送执行失败`,error);
    }
  }
  for (const {env} of regions.values()) await processDingTalkTodos(env);
}

const server = createServer(async (incoming,outgoing) => {
  try {
    const url = new URL(incoming.url,origin);
    const method = incoming.method;
    const token = String(incoming.headers.cookie||"").match(/(?:^|;\s*)regional_session=([a-f0-9]+)/)?.[1];
    const session = sessions.get(token);
    const account = session?.expires > Date.now() ? session.account : null;
    const chunks = [];
    for await (const chunk of incoming) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    if (url.pathname==="/__regional/sign-in" && method==="POST") {
      const fields = new URLSearchParams(body.toString());
      const selected = accounts.find(candidate=>candidate.id===fields.get("account"));
      if (!selected) return reply(outgoing,400,{message:"请选择演示身份"});
      if (token) sessions.delete(token);
      const freshToken = randomBytes(24).toString("hex");
      sessions.set(freshToken,{account:selected,expires:Date.now()+8*3600000});
      outgoing.writeHead(303,{"set-cookie":`regional_session=${freshToken}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`,
        location:safeDestination(fields.get("next"),selected)});
      return outgoing.end();
    }
    if (url.pathname==="/__regional/sign-in" || (!account && url.pathname==="/"))
      return reply(outgoing,200,signInPage(url.pathname==="/"?url.pathname+url.search:url.searchParams.get("next")||""),"text/html; charset=utf-8");
    if (url.pathname.startsWith("/assets/") || url.pathname==="/favicon.ico") {
      const response=await worker.fetch(new Request(url),{});
      outgoing.writeHead(response.status,Object.fromEntries(response.headers));
      return outgoing.end(Buffer.from(await response.arrayBuffer()));
    }
    if (!account) return reply(outgoing,401,{message:"请先选择本地演示身份"});
    const code = url.searchParams.get("region") || account.home;
    const region = regions.get(code);
    if (!region) return reply(outgoing,404,{message:"地区不存在"});
    const allowed = accessibleRegions(account);
    const canAccess = allowed.some(([key])=>key===code);
    const qrCode = url.pathname==="/" ? url.searchParams.get("category") : url.searchParams.get("pickup");
    const qr = qrCode ? region.sqlite.prepare("SELECT code,target,item_ids FROM claim_qrs WHERE code=? AND deleted=0").get(qrCode) : null;
    const kitQr=qrCode==="welcome-kit" || qr?.target==="welcome-kit";
    const office=locateOffice(account.id);
    const visitor = !canAccess;
    const visitorGet = ["/","/api/session","/api/bootstrap","/__regional/history-regions"].includes(url.pathname) ||
      (url.pathname==="/api/claim-qrs" && url.searchParams.get("code")===qrCode);
    const visitorPost = visitor && method==="POST" && qrClaimPaths.has(url.pathname)
      && JSON.parse(body.toString()||"{}").qrCode===qrCode;
    const personalHistory=method==="GET" && url.searchParams.get("scope")==="mine" &&
      (url.pathname==="/api/claims" || (url.pathname==="/api/desktop-claims" && !url.searchParams.has("category")));
    const personalWithdrawal=visitor && method==="POST" && url.pathname==="/api/desktop-claims/review"
      && JSON.parse(body.toString()||"{}").action==="withdraw";
    const inviteAccess=(url.pathname==="/" && url.searchParams.has("invite")) ||
      url.pathname==="/api/onboarding-claim" ||
      (url.pathname==="/api/session" && url.searchParams.has("invite"));
    if (visitor && !inviteAccess && !personalHistory && !personalWithdrawal && (!qr || (kitQr && office.region && office.region!==code) ||
        !((method==="GET"&&visitorGet)||(method==="POST"&&visitorPost))))
      return reply(outgoing,403,{message:"当前账号无该地区的管理或申领权限"});
    if (!visitor && code!==account.home && method==="POST" && url.pathname==="/api/desktop-claims")
      return reply(outgoing,403,{message:"请在所属地区提交电脑申领，现场领取请扫码"});
    if (url.pathname==="/__regional/overview") {
      if (account.id!=="owner") return reply(outgoing,403,{message:"仅总管理员可查看公司概览"});
      const list = [...regions].map(([key,{name,sqlite}])=>{
        const pending = sqlite.prepare("SELECT count(*) AS n FROM desktop_claim_requests WHERE status='pending'").get().n;
        const items = sqlite.prepare("SELECT count(*) AS n FROM items WHERE active=1").get().n;
        return `<tr><td><a href="/?region=${key}">${name}</a></td><td>${items}</td><td>${pending}</td></tr>`;
      }).join("");
      return reply(outgoing,200,pageShell("公司概览",`<section class="panel"><h1>公司概览</h1>
        <table><thead><tr><th>地区</th><th>在用物品</th><th>待确认申请</th></tr></thead><tbody>${list}</tbody></table></section>`),"text/html; charset=utf-8");
    }
    if (url.pathname==="/__regional/inbox") {
      const canReview=account.id==="owner" || region.sqlite.prepare(`SELECT 1 FROM member_access WHERE user_id=?
        AND EXISTS(SELECT 1 FROM json_each(permissions) WHERE value='review')`).get(account.id);
      if (!canReview) return reply(outgoing,403,{message:"没有本地区审批权限"});
      const messages=region.env.LOCAL_REVIEW_NOTIFICATIONS.filter(message=>message.userIds.includes(account.id)).map(message=>{
        const todo=region.sqlite.prepare("SELECT done FROM dingtalk_todos WHERE user_id=? AND kind='review' AND business_key=?")
          .get(account.id,String(message.id));
        return {...message,todoStatus:todo ? todo.done?"completed":"created" : null};
      });
      if (incoming.headers.accept?.includes("text/html")) {
        const content=messages.map(message=>`<article><h2>${escapeMarkup(message.title)}</h2>
          <a href="/?region=${code}&amp;view=approvals&amp;approval=${message.id}">查看并确认 #${message.id}</a>
          <p>${escapeMarkup(message.text.split("\n").find(line=>line.includes("申请人"))||"")}
            ${message.todoStatus==="created"?" · 模拟待办已创建":message.todoStatus==="completed"?" · 模拟待办已关闭":""}</p></article>`).join("");
        return reply(outgoing,200,pageShell("模拟审批通知",`<section class="panel"><h1>${region.name} · 模拟审批通知</h1>
          <a href="/?region=${code}&amp;view=approvals">返回申领确认</a>${content||"<p>暂无通知</p>"}</section>`),"text/html; charset=utf-8");
      }
      return reply(outgoing,200,messages);
    }
    if (url.pathname==="/__regional/history-regions" && method==="GET") {
      const choices=[...regions].filter(([id,{sqlite}])=>id===account.home || id===code ||
        sqlite.prepare("SELECT 1 FROM desktop_claim_requests WHERE user_id=? LIMIT 1").get(account.id));
      return reply(outgoing,200,choices.map(([id,{name}])=>({id,name})));
    }
    if (url.pathname.startsWith("/api/auth/")) return reply(outgoing,403,{message:"本地预览使用演示身份"});
    if (method==="POST" && url.pathname==="/api/member-access" && account.id!=="owner") {
      const fields=JSON.parse(body.toString()||"{}");
      if (fields.userId && !region.sqlite.prepare("SELECT 1 FROM directory_members WHERE user_id=?").get(fields.userId))
        return reply(outgoing,403,{message:"只能维护本地区成员权限"});
    }
    const perform = () => worker.fetch(new Request(url,{method,headers:{"cookie":workerCookie(account),"content-type":"application/json","user-agent":incoming.headers["user-agent"]||""},
      body:["GET","HEAD"].includes(method)?undefined:body}),region.env);
    let response;
    if (method==="GET" || method==="HEAD") response=await perform();
    else {
      response=await queueRegionalWrite(async ()=>{
        const result=await perform();
        if (result.ok && url.pathname==="/api/onboarding-kit") {
          await refreshToolkitNotifications();
        } else if (result.ok && todoPaths.has(url.pathname)) {
          for (const entry of regions.values()) await processDingTalkTodos(entry.env);
        }
        return result;
      });
    }
    if (url.pathname==="/api/session" && response.ok) {
      const payload=await response.json();
      return reply(outgoing,200,{...payload,regional:{region:code,name:region.name,home:account.home,visitor,
        owner:account.id==="owner",choices:visitor?[]:allowed.map(([id,value])=>({id,name:value.name}))}});
    }
    if (visitor && qr && url.pathname==="/api/bootstrap" && response.ok) {
      const payload=await response.json();
      const ids=new Set(JSON.parse(qr.item_ids||"[]"));
      const inventory=payload.inventory.filter(item=>qr.target==="custom-items"?ids.has(item.id):item.category_code===qr.target);
      const categories=new Set(inventory.map(item=>item.category_id));
      return reply(outgoing,200,{...payload,inventory,onboardingNeeded:false,kitAdminAvailable:false,
        categories:payload.categories.filter(item=>categories.has(item.id)),
        subcategories:payload.subcategories.filter(item=>categories.has(item.category_id)),departments:[]});
    }
    outgoing.writeHead(response.status,Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    if (!outgoing.headersSent) reply(outgoing,500,{message:"本地预览请求失败"});
    else outgoing.end();
  }
});

await queueRegionalWrite(refreshToolkitNotifications);
server.listen(port,"127.0.0.1",()=>console.log(`Regional preview: ${origin}/`));
let autoRefreshQueued=false;
setInterval(()=>{
  if (autoRefreshQueued) return;
  autoRefreshQueued=true;
  void queueRegionalWrite(refreshToolkitNotifications).catch(console.error).finally(()=>{autoRefreshQueued=false;});
},15000).unref();
