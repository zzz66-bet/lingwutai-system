import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import worker, { getCurrentUser, processDingTalkTodos, processRegionalToolkitAutoPush, processReviewNotifications,
  refreshCompanyDirectory, sendToolkitTestInvite, syncCompanyDirectory } from "../dist/server/index.js";

const root = resolve(import.meta.dirname, "..");
const { DINGTALK_CLIENT_ID, DINGTALK_CLIENT_SECRET, DINGTALK_AGENT_ID, SESSION_SECRET } = process.env;
if (!DINGTALK_CLIENT_ID?.trim() || !DINGTALK_CLIENT_SECRET?.trim() || !SESSION_SECRET || SESSION_SECRET.length < 32) {
  throw new Error("DINGTALK_CLIENT_ID, DINGTALK_CLIENT_SECRET and a SESSION_SECRET of at least 32 characters are required");
}
const origin = new URL(process.env.PUBLIC_BASE_URL || "");
if (origin.protocol !== "https:" || origin.pathname !== "/" || origin.username || origin.password || origin.search || origin.hash) {
  throw new Error("PUBLIC_BASE_URL must be an HTTPS origin");
}
const port = Number(process.env.PORT || 26667);
if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be a valid TCP port");
const dbPath = resolve(root, process.env.DATABASE_PATH || "data/lingwutai.sqlite");
mkdirSync(dirname(dbPath), { recursive: true });
function transaction(sqlite,action) {
  sqlite.exec("BEGIN IMMEDIATE");
  try {
    const result = action();
    sqlite.exec("COMMIT");
    return result;
  } catch (error) {
    sqlite.exec("ROLLBACK");
    throw error;
  }
}

const migrations = resolve(root, "drizzle");
const migrationNames=readdirSync(migrations).filter(file=>/^\d{4}_.+\.sql$/.test(file)).sort();
function openLedger(path) {
  const ledger=new DatabaseSync(path);
  ledger.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000");
  ledger.exec("CREATE TABLE IF NOT EXISTS local_schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
  const applied=ledger.prepare("SELECT name FROM local_schema_migrations WHERE name=?");
  const record=ledger.prepare("INSERT INTO local_schema_migrations(name) VALUES (?)");
  for (const name of migrationNames) transaction(ledger,()=>{
    if (applied.get(name)) return;
    ledger.exec(readFileSync(resolve(migrations,name),"utf8"));
    record.run(name);
  });
  return ledger;
}
const sqlite=openLedger(dbPath);

const databaseAdapter=ledger=>({
  prepare(sql) {
    const statement = ledger.prepare(sql);
    const bind = (...values) => ({
      first: () => statement.get(...values) ?? null,
      all: () => ({ results: statement.all(...values) }),
      run: () => {
        const result = statement.run(...values);
        return { meta: { changes: result.changes, last_row_id: result.lastInsertRowid } };
      },
    });
    return { bind, ...bind() };
  },
  batch(statements) {
    return transaction(ledger,() => statements.map((statement) => statement.run()));
  },
});
const robotCode = process.env.DINGTALK_ROBOT_CODE;
const useLingwuRobotApp = process.env.DINGTALK_ROBOT_USE_LINGWU_APP === "1" && robotCode === DINGTALK_CLIENT_ID;
const useDedicatedRobotApp = process.env.DINGTALK_ROBOT_APP_KEY && process.env.DINGTALK_ROBOT_APP_SECRET;
const env = { DB:databaseAdapter(sqlite), PRODUCTION_LOCAL: true, DINGTALK_CLIENT_ID, DINGTALK_CLIENT_SECRET, DINGTALK_AGENT_ID, SESSION_SECRET,
  PUBLIC_BASE_URL:origin.origin, LINGWU_OWNER_USER_ID:process.env.LINGWU_OWNER_USER_ID ||
    sqlite.prepare("SELECT user_id FROM regional_system_owner WHERE id=1").get()?.user_id,DINGTALK_CORP_ID:process.env.DINGTALK_CORP_ID,
  DINGTALK_ROBOT_CODE:robotCode,
  DINGTALK_ROBOT_APP_KEY:useDedicatedRobotApp ? process.env.DINGTALK_ROBOT_APP_KEY : useLingwuRobotApp ? DINGTALK_CLIENT_ID : undefined,
  DINGTALK_ROBOT_APP_SECRET:useDedicatedRobotApp ? process.env.DINGTALK_ROBOT_APP_SECRET : useLingwuRobotApp ? DINGTALK_CLIENT_SECRET : undefined };
const regions=new Map([
  ["xiamen",{name:"厦门分部",city:"厦门",adminDept:"1083485178",ledger:sqlite}],
  ["chengdu",{name:"成都分部",city:"成都",adminDept:"1061656185"}],
  ["beijing",{name:"北京分部",city:"北京",adminDept:"1035426266"}],
]);

function officeFor(id,details) {
  const row=details ?? sqlite.prepare(`SELECT COALESCE(NULLIF(trim(d.work_place),''),NULLIF(trim(u.work_place),''),'') address,a.region assignment
    FROM (SELECT ? user_id) p LEFT JOIN users u USING(user_id) LEFT JOIN directory_members d USING(user_id)
    LEFT JOIN toolkit_region_assignments a USING(user_id)`).get(id);
  const matches=[...regions].filter(([,data])=>row.address.normalize("NFKC").includes(data.city));
  const region=row.assignment ?? (matches.length===1?matches[0][0]:null);
  return {region,address:row.address,name:regions.get(region)?.name,source:row.assignment?"manual":region?"address":"unknown"};
}

function companyMembers() {
  return sqlite.prepare(`SELECT d.*,COALESCE(NULLIF(trim(d.work_place),''),NULLIF(trim(u.work_place),''),'') address,a.region assignment
    FROM directory_members d LEFT JOIN users u USING(user_id) LEFT JOIN toolkit_region_assignments a USING(user_id)`).all();
}

function memberIsLocal(member,code) {
  const location=officeFor(member.user_id,member).region;
  if (location) return location===code;
  const adminDept=sqlite.prepare(`SELECT d.department_id FROM directory_memberships d
    WHERE d.user_id=? AND d.department_id IN ('1083485178','1061656185','1035426266')`).all(member.user_id);
  return adminDept.length===1 ? adminDept[0].department_id===regions.get(code).adminDept : code==="xiamen";
}

function refreshRegionalDirectories() {
  const members=companyMembers();
  const departments=sqlite.prepare("SELECT * FROM directory_departments").all();
  const memberships=sqlite.prepare("SELECT * FROM directory_memberships").all();
  const sync=sqlite.prepare("SELECT synced_at,whole_company,last_error,full_synced_at FROM directory_sync WHERE id=1").get();
  for (const [code,{ledger}] of regions) {
    if (!ledger || ledger===sqlite) continue;
    const local=members.filter(member=>officeFor(member.user_id,member).region===code || memberIsLocal(member,code));
    const ids=new Set(local.map(member=>member.user_id));
    transaction(ledger,()=>{
      ledger.exec("DELETE FROM directory_memberships; DELETE FROM directory_members; DELETE FROM directory_departments;");
      const department=ledger.prepare("INSERT INTO directory_departments(id,parent_id,name,depth,sort_order) VALUES (?,?,?,?,?)");
      for (const row of departments) department.run(row.id,row.parent_id,row.name,row.depth,row.sort_order);
      const member=ledger.prepare("INSERT INTO directory_members(user_id,name,is_admin,hired_at,work_place) VALUES (?,?,0,?,?)");
      for (const row of local) member.run(row.user_id,row.name,row.hired_at,row.address);
      const membership=ledger.prepare("INSERT INTO directory_memberships(user_id,department_id) VALUES (?,?)");
      for (const row of memberships) if (ids.has(row.user_id)) membership.run(row.user_id,row.department_id);
      ledger.prepare("UPDATE directory_sync SET synced_at=?,whole_company=?,last_error=?,full_synced_at=? WHERE id=1")
        .run(sync.synced_at,sync.whole_company,sync.last_error,sync.full_synced_at);
    });
  }
}

function toolkitStatusElsewhere(code,userId,includeClosed) {
  let closed=false;
  for (const [other,{ledger}] of regions) {
    if (other===code || !ledger) continue;
    if (ledger.prepare(`SELECT 1 FROM welcome_kit_redemptions WHERE user_id=? UNION ALL
      SELECT 1 FROM claims WHERE user_id=? AND status IN ('completed','deleted')
      AND (pickup_qr_code='welcome-kit' OR request_key LIKE 'welcome:%') LIMIT 1`).get(userId,userId)) return "received";
    if (ledger.prepare("SELECT 1 FROM desktop_claim_requests WHERE user_id=? AND category_code='welcome-kit' AND status='pending' LIMIT 1").get(userId))
      return "pending";
    if (includeClosed && ledger.prepare("SELECT 1 FROM desktop_claim_requests WHERE user_id=? AND category_code='welcome-kit' LIMIT 1").get(userId))
      closed=true;
  }
  return closed?"history":null;
}

function startRegionalLedgers() {
  if (!env.LINGWU_OWNER_USER_ID) throw new Error("No existing administrator could be identified as the regional system owner");
  for (const [code,region] of regions) {
    if (!region.ledger) {
      region.ledger=openLedger(resolve(dirname(dbPath),code+".sqlite"));
      region.ledger.exec("UPDATE warehouses SET name='行政办公室' WHERE id=1 AND name='一号仓'");
      region.ledger.exec("UPDATE warehouses SET name='行政仓库' WHERE id=2 AND name='二号仓'");
      region.ledger.exec(`INSERT OR IGNORE INTO claim_qrs(code,name,target,warehouse_id,deleted)
        VALUES ('welcome-kit','入职工具包','custom-items',1,1)`);
    }
    region.env={...env,DB:region.ledger===sqlite?env.DB:databaseAdapter(region.ledger),
      LOCAL_REGION:code,LOCAL_REGION_NAME:region.name,REGIONAL_PRODUCTION:true,REGION_STRICT_ROLES:code!=="xiamen",
      LOCAL_ONBOARDING_LOCATE:officeFor,
      LOCAL_TOOLKIT_PROXY_MEMBERS() {
        return companyMembers().filter(member=>memberIsLocal(member,code)).map(member=>member.user_id);
      },
      LOCAL_ONBOARDING_MEMBERS(actorId) {
        return companyMembers().filter(member=>{
          const office=officeFor(member.user_id,member);
          return office.region===code || (!office.region && code==="xiamen" && actorId===env.LINGWU_OWNER_USER_ID);
        }).map(member=>member.user_id);
      },
      REGIONAL_MEMBERS(actor) {
        const assigned=region.ledger.prepare("SELECT user_id FROM member_access").all().map(row=>row.user_id);
        return [...new Set([...companyMembers().filter(row=>memberIsLocal(row,code)).map(row=>row.user_id),...assigned,actor.id])];
      },
      LOCAL_ONBOARDING_ASSIGN(id,assignment) {
        if (!sqlite.prepare("SELECT 1 FROM directory_members WHERE user_id=?").get(id) || (assignment!==null && !regions.has(assignment))) return false;
        if (assignment===null) sqlite.prepare("DELETE FROM toolkit_region_assignments WHERE user_id=?").run(id);
        else sqlite.prepare(`INSERT INTO toolkit_region_assignments(user_id,region) VALUES (?,?)
          ON CONFLICT(user_id) DO UPDATE SET region=excluded.region`).run(id,assignment);
        refreshRegionalDirectories();
        return true;
      },
      LOCAL_REGION_KIT_STATUS:(id,includeClosed)=>toolkitStatusElsewhere(code,id,includeClosed),
    };
  }
  refreshRegionalDirectories();
}
if (process.argv[2] === "--sync-company-directory") {
  try {
    await syncCompanyDirectory(env);
    const status = sqlite.prepare("SELECT synced_at,whole_company,last_error FROM directory_sync WHERE id=1").get();
    console.log(JSON.stringify({
      ...status,
      departments: sqlite.prepare("SELECT COUNT(*) AS total FROM directory_departments").get().total,
      members: sqlite.prepare("SELECT COUNT(*) AS total FROM directory_members").get().total,
    }));
    if (status.last_error || !status.whole_company) process.exitCode = 1;
  } finally {
    sqlite.close();
  }
}
const maxBodySize = 1024 * 1024;
if (process.argv[2]==="--send-toolkit-test") {
  try {
    const result=await sendToolkitTestInvite(env,process.argv[3]||"");
    console.log(JSON.stringify({status:result.status,...await result.json()}));
    if (!result.ok) process.exitCode=1;
  } finally {
    sqlite.close();
  }
}
const maintenanceMode=["--sync-company-directory","--send-toolkit-test"].includes(process.argv[2]);
if (!maintenanceMode) startRegionalLedgers();
const claimPaths=new Set(["/api/claims","/api/claims/category","/api/claims/custom-qr","/api/claims/welcome-kit"]);
const guardedWrites=new Set([...claimPaths,"/api/desktop-claims","/api/desktop-claims/review",
  "/api/desktop-claims/batch-review","/api/onboarding-claim","/api/onboarding-invites","/api/onboarding-kit","/api/toolkit-proxy",
  "/api/inventory/accounting","/api/inventory/import","/api/inventory/import-history","/api/claims/supplement",
  "/api/replenishments/manual","/api/replenishments/receipt-detail"]);
let pendingRegionalWrites=Promise.resolve();
function regionalWrite(action) {
  const job=pendingRegionalWrites.then(action);
  pendingRegionalWrites=job.catch(()=>{});
  return job;
}

function regionalError(status,code,message) {
  return Response.json({error:code,message},{status,headers:{"cache-control":"no-store"}});
}

function regionalPermissions(request,user) {
  const office=officeFor(user.id);
  const choices=[...regions].filter(([code,region])=>user.owner || (code==="xiamen" && user.permissions.length) ||
    region.ledger.prepare("SELECT 1 FROM member_access WHERE user_id=? AND json_array_length(permissions)>0").get(user.id));
  const home=office.region || choices[0]?.[0] || "xiamen";
  const requested=new URL(request.url).searchParams.get("region") || home;
  return {office,choices,home,requested};
}

function copyActor(user,ledger) {
  if (ledger===sqlite) return;
  const profile=sqlite.prepare("SELECT job_number,avatar,hired_at,hired_synced_at,work_place FROM users WHERE user_id=?").get(user.id);
  ledger.prepare(`INSERT INTO users(user_id,name,department_id,department_name,job_number,avatar,hired_at,hired_synced_at,work_place,role)
    VALUES (?,?,?,?,?,?,?,?,?,'employee') ON CONFLICT(user_id) DO UPDATE SET name=excluded.name,department_id=excluded.department_id,
    department_name=excluded.department_name,job_number=excluded.job_number,avatar=excluded.avatar,
    hired_at=excluded.hired_at,hired_synced_at=excluded.hired_synced_at,work_place=excluded.work_place`)
    .run(user.id,user.name,user.departmentId,user.department,profile?.job_number??null,profile?.avatar??null,
      profile?.hired_at??null,profile?.hired_synced_at??null,profile?.work_place??null);
}

async function routeProduction(request,body) {
  const url=new URL(request.url);
  const path=url.pathname;
  if (!path.startsWith("/api/") || path.startsWith("/api/auth/") || path==="/api/config") {
    if (!path.startsWith("/__regional/")) return worker.fetch(request,env,{});
  }
  const user=await getCurrentUser(request,env);
  if (!user) return path==="/api/session" ? worker.fetch(request,env,{}) :
    regionalError(401,"AUTH_REQUIRED","请先登录钉钉");
  const {office,choices,home,requested}=regionalPermissions(request,user);
  const region=regions.get(requested);
  if (!region) return regionalError(404,"INVALID_REGION","地区不存在");
  const manages=choices.some(([code])=>code===requested);
  const visitor=!manages && requested!==home;
  const pickup=url.searchParams.get("pickup");
  const qr=pickup && region.ledger.prepare("SELECT code,target,item_ids,warehouse_id FROM claim_qrs WHERE code=? AND deleted=0").get(pickup);
  const visitForPickup=Boolean(qr && (qr.code!=="welcome-kit" || !office.region || office.region===requested));
  const inviteAccess=path==="/api/onboarding-claim" || (path==="/api/session" && url.searchParams.has("invite"));
  const history=request.method==="GET" && url.searchParams.get("scope")==="mine" &&
    (path==="/api/claims" || (path==="/api/desktop-claims" && !url.searchParams.has("category")));
  const fields=body.length && request.method==="POST" ? JSON.parse(body.toString("utf8")) : {};
  const withdraw=path==="/api/desktop-claims/review" && fields?.action==="withdraw";
  if (visitor && !inviteAccess && !history && !withdraw && path!=="/__regional/history-regions" &&
    !(visitForPickup && (["/api/session","/api/bootstrap"].includes(path) ||
      (path==="/api/claim-qrs" && request.method==="GET" && url.searchParams.get("code")===pickup) ||
      (claimPaths.has(path) && request.method==="POST" && fields?.qrCode===pickup))))
    return regionalError(403,"REGION_FORBIDDEN","当前账号无法访问该地区，请从领取二维码进入");
  if (path==="/api/desktop-claims" && (request.method==="POST" || url.searchParams.has("category")) &&
    (requested!==home || (!office.region && !manages)))
    return regionalError(403,"REGION_SCAN_REQUIRED","请到领取地点扫码申领");
  if (path==="/__regional/history-regions") {
    return Response.json([...regions].filter(([id,{ledger}])=>id===home || id===requested || ledger.prepare(
      "SELECT 1 FROM desktop_claim_requests WHERE user_id=? LIMIT 1").get(user.id)).map(([id,value])=>({id,name:value.name})));
  }
  if (path==="/__regional/overview") {
    if (!user.owner) return regionalError(403,"ADMIN_REQUIRED","仅总管理员可查看公司概览");
    const rows=[...regions].map(([id,{name,ledger}])=>`<tr><td><a href="/?region=${id}">${name}</a></td><td>${ledger.prepare("SELECT COUNT(*) n FROM items WHERE active=1").get().n}</td><td>${ledger.prepare("SELECT COUNT(*) n FROM desktop_claim_requests WHERE status='pending'").get().n}</td></tr>`).join("");
    return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>公司概览</title><link rel="stylesheet" href="/assets/app.css"><main class="content"><section class="panel"><h1>公司概览</h1><table><thead><tr><th>地区</th><th>在用物品</th><th>待确认申请</th></tr></thead><tbody>${rows}</tbody></table></section></main></html>`,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}});
  }
  if (path.startsWith("/__regional/")) return regionalError(404,"NOT_FOUND","没有此页面");
  copyActor(user,region.ledger);
  const callWorker=()=>worker.fetch(request,region.env,{});
  if (path==="/api/session") {
    const original=await callWorker();
    const session=await original.json();
    return Response.json({...session,regional:{region:requested,name:region.name,home,visitor,
      owner:user.owner,demo:false,scanOnly:!office.region&&!manages,
      choices:choices.map(([id,value])=>({id,name:value.name}))}},{headers:{"cache-control":"no-store"}});
  }
  if (visitor && path==="/api/bootstrap") {
    url.searchParams.set("scope","employee");
    const response=await worker.fetch(new Request(url,request),region.env,{});
    if (!response.ok) return response;
    const result=await response.json();
    const itemIds=new Set(JSON.parse(qr.item_ids||"[]"));
    const inventory=result.inventory.filter(item=>qr.target==="custom-items" ? itemIds.has(item.id) : item.category_code===qr.target);
    const categories=new Set(inventory.map(item=>item.category_id));
    return Response.json({...result,inventory,inventoryWarehouseBalances:[],transferSuggestions:[],warehouseShortages:[],
      categories:result.categories.filter(row=>categories.has(row.id)),subcategories:result.subcategories.filter(row=>categories.has(row.category_id)),
      departments:[],onboardingNeeded:false},{headers:{"cache-control":"no-store"}});
  }
  return request.method==="POST" && guardedWrites.has(path) ? regionalWrite(callWorker) : callWorker();
}

const server = maintenanceMode ? null : createServer(async (incoming, outgoing) => {
  try {
    const method = incoming.method || "GET";
    const headers = new Headers();
    for (const [name,value] of Object.entries(incoming.headers)) {
      if (value != null) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
    }
    const chunks = [];
    let size = 0;
    if (method !== "GET" && method !== "HEAD") {
      for await (const chunk of incoming) {
        size += chunk.length;
        if (size > maxBodySize) {
          outgoing.writeHead(413, { connection: "close" });
          outgoing.end();
          return;
        }
        chunks.push(chunk);
      }
    }
    const path = incoming.url || "/";
    if (!path.startsWith("/") || path.startsWith("//")) {
      outgoing.writeHead(400).end();
      return;
    }
    const body=Buffer.concat(chunks);
    const request = new Request(origin.origin + path, { method, headers, body: body.length ? body : undefined });
    const response = await routeProduction(request,body);
    const responseHeaders = Object.fromEntries(response.headers);
    const cookies = response.headers.getSetCookie();
    if (cookies.length) responseHeaders["set-cookie"] = cookies;
    outgoing.writeHead(response.status, responseHeaders);
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error("http_request_failed", error.message);
    if (!outgoing.headersSent) outgoing.writeHead(500, { "content-type": "application/json; charset=utf-8" });
    outgoing.end(JSON.stringify({error:"REQUEST_FAILED",message:"服务暂时不可用"}));
  }
});
if (server) {
  server.listen(port, "0.0.0.0", () => console.log("Lingwutai listening on 0.0.0.0:" + port));
  const jobs=new Set();
  function runJob(job) {
    if (jobs.has(job)) return;
    jobs.add(job);
    return job(env).catch(error=>console.error("background_job_failed",job.name,error.message)).finally(()=>jobs.delete(job));
  }
  const jobsRunning=new Set();
  function tick(job) {
    const promise=runJob(job);
    if (promise) {
      jobsRunning.add(promise);
      void promise.finally(()=>jobsRunning.delete(promise));
    }
  }
  const regionalJobs=job=>Promise.all([...regions.values()].map(({env:regionEnv})=>
    job(regionEnv).catch(error=>console.error("regional_job_failed",regionEnv.LOCAL_REGION,job.name,error.message))));
  const reviewJobs=()=>regionalJobs(processReviewNotifications);
  const todoJobs=()=>regionalJobs(processDingTalkTodos);
  const toolkitJobs=()=>regionalWrite(()=>regionalJobs(processRegionalToolkitAutoPush));
  let syncRequested=false;
  const directoryJobs=async()=>{
    const needsAddresses=sqlite.prepare("SELECT 1 FROM directory_members WHERE work_place IS NULL LIMIT 1").get();
    if (syncRequested || needsAddresses) {
      syncRequested=false;
      await syncCompanyDirectory(env);
    } else await refreshCompanyDirectory(env);
    refreshRegionalDirectories();
  };
  for (const entry of regions.values()) entry.env.REGIONAL_DIRECTORY_REFRESH=()=>{syncRequested=true;tick(directoryJobs);};
  const notificationTimer=setInterval(()=>{tick(reviewJobs);tick(todoJobs);},5000);
  const toolkitTimer=setInterval(()=>tick(toolkitJobs),30000);
  const directoryTimer=setInterval(()=>tick(directoryJobs),15*60*1000);
  tick(reviewJobs);
  tick(todoJobs);
  tick(toolkitJobs);
  tick(directoryJobs);
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, () => {
      clearInterval(notificationTimer);
      clearInterval(toolkitTimer);
      clearInterval(directoryTimer);
      server.close(async()=>{ await Promise.allSettled(jobsRunning); for (const {ledger} of regions.values()) ledger.close(); });
    });
  }
}
