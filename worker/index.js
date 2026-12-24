import { HTML, CSS, JS, QRJS, EXCELJS } from "./assets.js";

const jsonHeaders = { "content-type": "application/json; charset=utf-8" };
const seedCatalog = [
  [1, "礼品", "gift", 30],
  [2, "办公用品", "office", 10],
  [3, "办公电脑", "computer", 20],
];
const seedSubcategories = [
  [1, 1, "节日礼品", "seasonal-gifts", 10],
  [2, 1, "品牌周边", "brand-merch", 20],
  [3, 2, "办公文具", "stationery", 10],
  [4, 2, "办公耗材", "consumables", 20],
  [5, 2, "办公设备", "equipment", 30],
  [6, 3, "电脑整机", "computers", 10],
];
const seedItems = [
  [1, 1, "咖啡礼盒", "GFT-001", "盒", 24, 10],
  [2, 1, "节日礼袋", "GFT-002", "袋", 18, 8],
  [3, 2, "品牌雨伞", "GFT-003", "把", 32, 12],
  [4, 2, "定制保温杯", "GFT-004", "个", 15, 8],
  [5, 3, "黑色签字笔", "OFF-001", "支", 18, 100],
  [6, 3, "会议记录本", "OFF-002", "本", 86, 50],
  [7, 4, "A4 复印纸", "OFF-003", "包", 6, 20],
  [8, 4, "牛皮纸文件袋", "OFF-004", "个", 21, 50],
  [9, 5, "降噪耳机", "OFF-005", "个", 42, 20],
];
const OFFICE_WAREHOUSE_NAME = "行政办公室";
const STORAGE_WAREHOUSE_NAME = "行政仓库";

function requestedWarehouseId(body, fallback = 1) {
  const value = Number(body?.warehouseId ?? body?.warehouseID ?? fallback);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

function scopedCategoryCode(warehouseId, code) {
  const plain = String(code || "").replace(/^wh\d+-/, "");
  if (warehouseId === 1) return plain;
  return `wh${warehouseId}-${plain}`.slice(0, 150);
}

function labelForCatalog(isMajor) {
  return isMajor ? "大类" : "小类";
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/") return textResponse(HTML, "text/html; charset=utf-8");
      if (url.pathname === "/favicon.ico") return new Response(null, { status: 204 });
      if (url.pathname === "/assets/app.css") return textResponse(CSS, "text/css; charset=utf-8", 86400);
      if (url.pathname === "/assets/app.js") return textResponse(JS, "text/javascript; charset=utf-8", 300);
      if (url.pathname === "/assets/exceljs.js") return textResponse(EXCELJS,"text/javascript; charset=utf-8",86400);
      if (url.pathname === "/assets/qrcode.js") return textResponse(QRJS, "text/javascript; charset=utf-8", 86400);
      if (url.pathname === "/api/config") return json({ clientId: env.DINGTALK_CLIENT_ID || "", agentId: env.DINGTALK_AGENT_ID || "" });
      if (!url.pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });

      const user = await getCurrentUser(request, env);
      const itemRoute=/^\/api\/items\/(\d+)$/.exec(url.pathname);
      const deletingItem=request.method==="DELETE" && itemRoute;
      const itemDeletion=url.pathname==="/api/items/deletion" && request.method==="POST";
      if (env.LOCAL_REFERENCE && user?.source === "preview" && !["GET","HEAD"].includes(request.method) && !(env.LOCAL_METADATA && (deletingItem || itemDeletion || ["/api/claim-qrs","/api/warehouses/locations","/api/claims/warehouse-address","/api/warehouses/transfer"].includes(url.pathname)))) return json({error:"READ_ONLY_REFERENCE",message:"原表数据预览仅供查看和导出"},405);
      if (url.pathname === "/api/session" && request.method === "GET") {
        return json({ authenticated: Boolean(user), user, dingTalkConfigured: Boolean(env.DINGTALK_CLIENT_ID && env.DINGTALK_CLIENT_SECRET) });
      }
      if (url.pathname === "/api/auth/dingtalk/start" && request.method === "GET") return await startDingTalkOAuth(request, env, url);
      if (url.pathname === dingTalkCallbackPath && request.method === "GET") return await finishDingTalkOAuth(request, env, url);
      if (url.pathname === "/api/auth/dingtalk" && request.method === "POST") return await dingTalkLogin(request, env);
      if (!user) return json({ error: "AUTH_REQUIRED" }, 401);

      if (url.pathname === "/api/bootstrap" && request.method === "GET") {
        const profile = url.searchParams.get("scope")==="employee" ? {...user,role:"employee"} : user;
        return await bootstrapResponse(env, profile, user);
      }
      if (url.pathname === "/api/warehouses/locations" && ["GET","POST"].includes(request.method)) return await warehouseLocations(request,env,user);
      if (url.pathname === "/api/warehouses" && ["GET","POST"].includes(request.method)) return await warehouseAdmin(request,env,user);
      if (url.pathname === "/api/warehouses/transfer" && request.method === "POST") return await transferStock(request,env,user);
      if (url.pathname === "/api/claim-qrs" && ["GET","POST"].includes(request.method)) return await claimQrAdmin(request,env,user,url);
      if (url.pathname === "/api/member-access" && ["GET","POST"].includes(request.method)) return await manageMemberAccess(request,env,user,url,ctx);
      if (url.pathname === "/api/onboarding-invites" && ["GET","POST"].includes(request.method)) return await manageOnboardingInvites(request,env,user,url);
      if (env.LOCAL_REGION && url.pathname === "/api/onboarding-kit" && ["GET","POST"].includes(request.method)) return await manageRegionalToolkit(request,env,user,url);
      if (env.LOCAL_REGION && url.pathname === "/api/toolkit-proxy" && ["GET","POST"].includes(request.method)) return await toolkitProxy(request,env,user,url);
      if (url.pathname === "/api/onboarding-claim" && ["GET","POST"].includes(request.method)) return await redeemOnboardingInvite(request,env,user,url);
      if (url.pathname === "/api/desktop-claims" && ["GET","POST"].includes(request.method)) return await desktopClaims(request,env,user,url);
      if (url.pathname === "/api/desktop-claims/review" && request.method==="POST") return await reviewDesktopClaim(request,env,user);
      if (url.pathname === "/api/desktop-claims/batch-review" && request.method==="POST") return await batchClaimReview(request,env,user);
      if (url.pathname === "/api/claims/warehouse-address" && request.method === "POST") return await updateClaimAddresses(request,env,user);
      if (request.method==="POST" && ["/api/claims/custom-qr","/api/claims/welcome-kit","/api/claims/category","/api/claims"].includes(url.pathname))
        return await submitQrClaim(request,env,user,url);
      if (url.pathname === "/api/claims/delete" && request.method === "POST") return await deleteClaims(request,env,user);
      if (url.pathname === "/api/claims" && request.method === "GET") return reportClaims(url, env, user);
      if (url.pathname === "/api/legacy-claim-owners" && ["GET","POST"].includes(request.method)) return legacyClaimOwners(request,env,user,url);
      if (url.pathname === "/api/replenishments/history" && request.method === "GET") return await replenishmentHistory(url, env, user);
      if (url.pathname === "/api/replenishments/manual" && request.method === "POST") return await manualIntake(request, env, user);
      if (url.pathname === "/api/replenishments/receipt-detail" && ["GET","POST"].includes(request.method)) return await receiptDetail(request,env,user,url);
      if (url.pathname === "/api/claims/supplement" && ["GET","POST"].includes(request.method)) return await claimSupplement(request,env,user,url);
      if (url.pathname === "/api/inventory/accounting" && ["GET","POST"].includes(request.method)) return await stockAccounting(request,env,user,url);
      if (url.pathname === "/api/inventory/import-history" && ["GET","POST"].includes(request.method)) return await stockImportHistory(request,env,user,url);
      if (url.pathname === "/api/replenishments/reverse" && request.method === "POST") return await reverseIntake(request, env, user);
      if (/^\/api\/claims\/\d+$/.test(url.pathname) && request.method === "PATCH") return await updateClaim(request, env, user, Number(url.pathname.split("/").pop()));
      if (url.pathname === "/api/replenishments/generate" && request.method === "POST") return await generateReplenishments(request, env, user);
      if (url.pathname === "/api/replenishments/complete-all" && request.method === "POST") return await completeAllReplenishments(request, env, user);
      if (/^\/api\/replenishments\/\d+$/.test(url.pathname) && request.method === "PATCH") return await updateReplenishment(request, env, user, Number(url.pathname.split("/").pop()));
      if (/^\/api\/replenishments\/\d+\/complete$/.test(url.pathname) && request.method === "POST") return await completeReplenishment(request, env, user, Number(url.pathname.split("/")[3]));
      if (/^\/api\/replenishments\/\d+\/cancel$/.test(url.pathname) && request.method==="POST") return await cancelReplenishment(env,user,Number(url.pathname.split("/")[3]));
      if (itemRoute && request.method === "PATCH") return await updateItem(request,env,user,Number(itemRoute[1]));
      if (deletingItem) return await archiveItem(env,user,Number(itemRoute[1]));
      if (itemDeletion) return await itemDeletionBatch(request,env,user);
      if (url.pathname === "/api/catalog" && request.method === "POST") return await maintainCatalog(request, env, user);
      if (url.pathname === "/api/inventory/movements" && request.method === "GET") return await stockMovements(url, env, user);
      if (url.pathname === "/api/inventory/import" && request.method === "POST") return await importInventory(request, env, user);
      if (url.pathname === "/api/inventory/warehouse-count" && request.method === "POST") return await importWarehouseCount(request,env,user);
      return json({ error: "NOT_FOUND" }, 404);
    } catch (error) {
      if (error instanceof DeletedClaim) return json({error:"CLAIM_DELETED",message:"该领用记录已删除，请重新扫码发起领用"},409);
      if (String(error?.message).includes("WAREHOUSE_ARCHIVED")) return json({error:"INVALID_WAREHOUSE",message:"仓库已删除，请重新选择"},409);
      if (String(error?.message).includes("TRANSFER_DIRECTION")) return transferDirectionDenied();
      if (String(error?.message).includes("WAREHOUSE_STOCK")) return json({error:"WAREHOUSE_STOCK",message:"库存不足或已被预占，请刷新分仓库存"},409);
      if (String(error?.message).includes("MONTH_CLOSED")) return json({error:"MONTH_CLOSED",message:"该业务月份已结账，请先反结账"},409);
      if (error instanceof AdminRequired) return json({error:"ADMIN_REQUIRED",message:error.message},403);
      console.error("request_failed", error?.message || error);
      return json({ error: "REQUEST_FAILED", message: error?.message || "服务暂时不可用" }, 500);
    }
  },
};

function textResponse(body, contentType, maxAge = 0) {
  return new Response(body, { headers: { "content-type": contentType, "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store" } });
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...jsonHeaders, "cache-control": "no-store", ...headers } });
}

export async function getCurrentUser(request, env) {
  const cookie = request.headers.get("cookie") || "";
  const token = cookie.split(/;\s*/).find((part) => part.startsWith("lw_session="))?.slice(11);
  if (token && env.SESSION_SECRET) {
    const payload = await verifySession(token, env.SESSION_SECRET);
    if (payload?.user && payload.exp > Date.now()) {
      const user = payload.user;
      if (user.source==="dingtalk" && env.DB) {
        const access=await env.DB.prepare("SELECT permissions FROM member_access WHERE user_id=?").bind(user.id).first();
        const owner=Boolean(env.LINGWU_OWNER_USER_ID && user.id===env.LINGWU_OWNER_USER_ID);
        const legacyAdmin=!env.REGION_STRICT_ROLES && (user.role==="admin" || Boolean(await env.DB.prepare("SELECT 1 FROM app_admins WHERE user_id=?").bind(user.id).first()));
        const assigned=access ? JSON.parse(access.permissions) : null;
        const permissions=owner ? ownerPermissions(assigned) : assigned ?? (legacyAdmin ? legacyAdminScopes : []);
        return {...user,role:permissions.some(scope=>scope!=="toolkit_proxy")?"admin":"employee",permissions,owner};
      }
      return user;
    }
  }
  const email = request.headers.get("oai-authenticated-user-email");
  const nameHeader = request.headers.get("oai-authenticated-user-full-name");
  const host = new URL(request.url).hostname;
  if (!env.PRODUCTION_LOCAL && (email || host === "localhost" || host === "127.0.0.1")) {
    return { id: email || "preview-admin", name: decodeName(nameHeader) || "行政管理员", department: "行政与人力资源部", departmentId: "preview-admin-dept", role: "admin", source: "preview" };
  }
  return null;
}

function decodeName(value) {
  if (!value) return "";
  try { return decodeURIComponent(value); } catch { return value; }
}

async function dingTalkLogin(request, env) {
  if (!env.DINGTALK_CLIENT_ID || !env.DINGTALK_CLIENT_SECRET || !env.SESSION_SECRET) return json({ error: "DINGTALK_NOT_CONFIGURED" }, 503);
  const { code } = await request.json();
  if (!code || typeof code !== "string") return json({ error: "INVALID_AUTH_CODE" }, 400);
  const accessToken = await dingTalkAppToken(env);
  const basicResponse = await fetch(`https://oapi.dingtalk.com/topapi/v2/user/getuserinfo?access_token=${encodeURIComponent(accessToken)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code }),
  });
  const basicData = await basicResponse.json();
  const userId = basicData?.result?.userid;
  if (!basicResponse.ok || basicData.errcode !== 0 || !userId) throw new Error(basicData.errmsg || "无法取得钉钉员工身份");
  return completeDingTalkLogin(env,accessToken,userId,basicData.result.name);
}

async function dingTalkAppToken(env,signal) {
  const tokenResponse = await fetch("https://api.dingtalk.com/v1.0/oauth2/accessToken", {
    method: "POST",
    signal,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ appKey: env.DINGTALK_CLIENT_ID, appSecret: env.DINGTALK_CLIENT_SECRET }),
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.accessToken) throw new Error("钉钉应用凭证校验失败");
  return tokenData.accessToken;
}

const dingTalkCallbackPath = "/api/auth/dingtalk/callback";

function oauthStateCookie(value, age) {
  return "lw_oauth=" + value + "; Path=" + dingTalkCallbackPath + "; HttpOnly; Secure; SameSite=Lax; Max-Age=" + age;
}

async function startDingTalkOAuth(request, env, url) {
  if (!env.DB || !env.DINGTALK_CLIENT_ID || !env.DINGTALK_CLIENT_SECRET || !env.SESSION_SECRET) return json({error:"DINGTALK_NOT_CONFIGURED"},503);
  if (url.protocol !== "https:") return json({error:"HTTPS_REQUIRED"},400);
  const next = new URL("/", url.origin);
  for (const key of ["category", "corpid", "invite", "region"]) {
    const value = url.searchParams.get(key);
    if (value && /^[\w-]{1,150}$/.test(value)) next.searchParams.set(key, value);
  }
  if (url.searchParams.get("view")==="approvals") next.searchParams.set("view","approvals");
  if (/^\d{1,15}$/.test(url.searchParams.get("approval")||"")) next.searchParams.set("approval",url.searchParams.get("approval"));
  const nonce = crypto.randomUUID();
  const state = base64url(JSON.stringify({nonce, next:next.pathname + next.search, exp:Date.now()+300000}));
  const signed = state + "." + await hmac(state, env.SESSION_SECRET);
  const authorize = new URL("https://login.dingtalk.com/oauth2/auth");
  authorize.search = new URLSearchParams({
    redirect_uri:url.origin+dingTalkCallbackPath, response_type:"code", client_id:env.DINGTALK_CLIENT_ID,
    scope:"openid", prompt:"consent", state:nonce,
  }).toString();
  return new Response(null,{status:302,headers:{location:authorize.href,"set-cookie":oauthStateCookie(signed,300),"cache-control":"no-store"}});
}

async function finishDingTalkOAuth(request, env, url) {
  const stateCookie = (request.headers.get("cookie") || "").split(/;\s*/).find((part)=>part.startsWith("lw_oauth="))?.slice(9);
  const state = stateCookie && env.SESSION_SECRET ? await verifySession(stateCookie, env.SESSION_SECRET) : null;
  const code = url.searchParams.get("authCode") || url.searchParams.get("code");
  if (!state || state.exp < Date.now() || state.nonce!==url.searchParams.get("state") || typeof state.next!=="string" || !/^\/(?:\?|$)/.test(state.next)) {
    return json({error:"INVALID_OAUTH_STATE",message:"登录已失效，请返回领物台重新登录"},400);
  }
  const headers = new Headers({"cache-control":"no-store","referrer-policy":"no-referrer"});
  headers.append("set-cookie",oauthStateCookie("",0));
  try {
    if (!code || url.searchParams.has("error")) throw new Error("Authorization was not completed");
    const tokenResponse = await fetch("https://api.dingtalk.com/v1.0/oauth2/userAccessToken",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({clientId:env.DINGTALK_CLIENT_ID,clientSecret:env.DINGTALK_CLIENT_SECRET,code,grantType:"authorization_code"}),
    });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.accessToken) throw new Error("User token exchange failed");
    const identityResponse = await fetch("https://api.dingtalk.com/v1.0/contact/users/me",{
      headers:{"x-acs-dingtalk-access-token":token.accessToken},
    });
    const identity = await identityResponse.json();
    if (!identityResponse.ok || !identity.unionId) throw new Error("User identity lookup failed");
    const accessToken = await dingTalkAppToken(env);
    const matchResponse = await fetch(`https://oapi.dingtalk.com/topapi/user/getbyunionid?access_token=${encodeURIComponent(accessToken)}`,{
      method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({unionid:identity.unionId}),
    });
    const match = await matchResponse.json();
    if (!matchResponse.ok || match.errcode!==0 || !match.result?.userid) throw new Error("Organization membership lookup failed");
    const login = await completeDingTalkLogin(env,accessToken,match.result.userid,identity.nick);
    headers.append("set-cookie",login.headers.get("set-cookie"));
    headers.set("location",state.next);
  } catch (error) {
    console.error("dingtalk_oauth_failed",error.message);
    const next = new URL(state.next,url.origin);
    next.searchParams.set("login_error","dingtalk");
    headers.set("location",next.pathname+next.search);
  }
  return new Response(null,{status:303,headers});
}

async function dingTalkUserDetail(accessToken,userId,signal) {
  const detailResponse = await fetch(`https://oapi.dingtalk.com/topapi/v2/user/get?access_token=${encodeURIComponent(accessToken)}`, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ userid: userId, language: "zh_CN" }),
  });
  const detailData = await detailResponse.json();
  if (!detailResponse.ok || detailData.errcode !== 0) throw new Error(detailData.errmsg || "无法取得员工详情");
  return detailData.result || {};
}

function dingTalkHireTime(value) {
  const timestamp=Number(value);
  return Number.isSafeInteger(timestamp)&&timestamp>0 ? timestamp : null;
}

function dingTalkWorkPlace(detail) {
  return typeof detail.work_place==="string" ? detail.work_place.trim().slice(0,250) : "";
}

async function completeDingTalkLogin(env,accessToken,userId,fallbackName) {
  const detail=await dingTalkUserDetail(accessToken,userId);
  let department = "未分配部门";
  const departmentIds = Array.isArray(detail.dept_id_list) ? detail.dept_id_list : [];
  const departmentId = [detail.main_department_id, ...departmentIds].find((id) => id && departmentIds.some((entry) => String(entry) === String(id)));
  if (departmentId) {
    const deptResponse = await fetch(`https://oapi.dingtalk.com/topapi/v2/department/get?access_token=${encodeURIComponent(accessToken)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ dept_id: departmentId, language: "zh_CN" }),
    });
    const deptData = await deptResponse.json();
    if (deptData?.result?.name) department = deptData.result.name;
  }
  const user = { id: userId, name: detail.name || fallbackName || "钉钉员工", department, departmentId: departmentId ? String(departmentId) : "", jobNumber: detail.job_number || "", avatar: detail.avatar || "", role: detail.admin ? "admin" : "employee", source: "dingtalk" };
  if (env.DB) {
    await ensureSeedData(env.DB,env.PRODUCTION_LOCAL);
    await env.DB.prepare(`INSERT INTO users (user_id,name,department_id,department_name,job_number,avatar,role,hired_at,hired_synced_at,work_place,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(user_id) DO UPDATE SET name=excluded.name,department_id=excluded.department_id,
      department_name=excluded.department_name,job_number=excluded.job_number,avatar=excluded.avatar,role=excluded.role,hired_at=excluded.hired_at,
      hired_synced_at=excluded.hired_synced_at,work_place=excluded.work_place,updated_at=CURRENT_TIMESTAMP`)
      .bind(user.id,user.name,user.departmentId,user.department,user.jobNumber,user.avatar,user.role,dingTalkHireTime(detail.hired_date),Date.now(),dingTalkWorkPlace(detail)).run();
  }
  const session = await createSession(user, env.SESSION_SECRET);
  return json({ authenticated: true, user }, 200, { "set-cookie": `lw_session=${session}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=28800` });
}

async function createSession(user, secret) {
  const body = base64url(JSON.stringify({ user, exp: Date.now() + 8 * 60 * 60 * 1000 }));
  return `${body}.${await hmac(body, secret)}`;
}

async function verifySession(token, secret) {
  const [body, signature] = token.split(".");
  if (!body || !signature || (await hmac(body, secret)) !== signature) return null;
  try { return JSON.parse(fromBase64url(body)); } catch { return null; }
}

async function hmac(value, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return bytesToBase64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}

function base64url(value) { return bytesToBase64url(new TextEncoder().encode(value)); }
function bytesToBase64url(bytes) { let binary = ""; for (const byte of bytes) binary += String.fromCharCode(byte); return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function fromBase64url(value) { const normalized = value.replace(/-/g, "+").replace(/_/g, "/"); const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4)); return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0))); }

async function welcomeKitEligibility(env,user,reviewing=false) {
  if (user.source!=="dingtalk" || !env.DB) return "unavailable";
  const db=env.DB;
  if (await receivedWelcomeKit(db,user.id)) return "received";
  const otherRegion = await env.LOCAL_REGION_KIT_STATUS?.(user.id);
  if (otherRegion) return otherRegion;
  if (reviewing) return "new-hire";
  if (await toolkitProxyOnly(env)) return "proxy-only";
  const employee=await db.prepare(`SELECT COALESCE(u.hired_at,m.hired_at) AS hired_at,u.hired_synced_at
    FROM (SELECT ? AS user_id) p LEFT JOIN users u USING(user_id) LEFT JOIN directory_members m USING(user_id)`).bind(user.id).first();
  const now=Date.now();
  let hiredAt=employee?.hired_at;
  if (!hiredAt && employee?.hired_synced_at===null && env.DINGTALK_CLIENT_ID && env.DINGTALK_CLIENT_SECRET) {
    const lock=await db.prepare("UPDATE users SET hired_synced_at=? WHERE user_id=? AND hired_synced_at IS NULL").bind(now,user.id).run();
    if (lock.meta.changes) {
      try {
        const signal=AbortSignal.timeout(2500);
        const detail=await dingTalkUserDetail(await dingTalkAppToken(env,signal),user.id,signal);
        hiredAt=dingTalkHireTime(detail.hired_date);
        await db.prepare("UPDATE users SET hired_at=? WHERE user_id=? AND hired_synced_at=?").bind(hiredAt,user.id,now).run();
      } catch {
        // A later sign-in will fetch the profile again.
      }
    }
  }
  if (Number.isSafeInteger(hiredAt) && hiredAt>=newHireStart(now) && hiredAt<=now) return "new-hire";
  if (user.role==="admin") return "privileged";
  return "ineligible";
}

function newHireStart(now) {
  const day=86400000, offset=8*3600000;
  return (Math.floor((now+offset)/day)-6)*day-offset;
}

function receivedWelcomeKit(db,userId) {
  return db.prepare(`SELECT 1 FROM welcome_kit_redemptions WHERE user_id=?
    UNION ALL SELECT 1 FROM claims WHERE user_id=? AND status IN ('completed','deleted')
      AND (pickup_qr_code='welcome-kit' OR request_key LIKE 'welcome:%') LIMIT 1`).bind(userId,userId).first();
}

function pendingWelcomeKit(db,userId) {
  return db.prepare("SELECT id FROM desktop_claim_requests WHERE user_id=? AND category_code='welcome-kit' AND status='pending' LIMIT 1")
    .bind(userId).first();
}

function welcomeKitDenied(eligibility) {
  if (eligibility==="proxy-only") return json({error:"KIT_PROXY_ONLY",message:"入职工具包由人事部门统一代领"},403);
  if (eligibility==="received") return json({error:"KIT_ALREADY_CLAIMED",message:"入职工具包已领取，每个账号限领一次"},409);
  if (eligibility==="pending") return json({error:"KIT_PENDING",message:"你已有一份入职工具包申请待确认"},409);
  return json({error:"KIT_NOT_ELIGIBLE",message:"入职工具包仅供入职 7 天内的新人和管理员申领"},403);
}

async function bootstrapResponse(env, user, identity=user) {
  if (!env.DB || env.LOCAL_REFERENCE || (user.source === "preview" && !env.LOCAL_PREVIEW_DB))
    return json(env.LOCAL_REFERENCE ? {...env.LOCAL_REFERENCE,user,onboardingNeeded:false,metadataEditable:Boolean(env.LOCAL_METADATA),warehouses:[{id:1,name:OFFICE_WAREHOUSE_NAME,address:""},{id:3,name:STORAGE_WAREHOUSE_NAME,address:""}]} : demoPayload(user));
  await ensureSeedData(env.DB,env.PRODUCTION_LOCAL);
  const inventoryScope=user.role==="admin" && canManage(identity,"inventory");
  const claimsScope=user.role==="admin" && canManage(identity,"claims");
  const claimsStatement = claimsScope
    ? env.DB.prepare(claimRowsSQL+" WHERE cl.status<>'deleted' ORDER BY cl.created_at DESC,cl.id DESC LIMIT 100")
    : env.DB.prepare(employeeClaimRowsSQL(employeeClaimMatchScope([]),false)).bind(user.id,user.id,4,0);
  const [inventory, claims, replenishments, departments, categories, subcategories, profile, warehouses, sources, shortages, kitEligibility, kitPending, stockByWarehouse] = await Promise.all([
    env.DB.prepare("SELECT i.id,i.name,i.sku,i.unit,i.stock,i.safety_stock,i.storage_location,i.storage_warehouse_id,i.warehouse_id,(SELECT quantity FROM warehouse_inventory WHERE warehouse_id=1 AND item_id=i.id) AS primary_stock,i.active AS item_active,(i.active AND s.active AND c.active) AS active,i.updated_at,s.id AS subcategory_id,s.name AS subcategory_name,c.id AS category_id,c.name AS category_name,c.code AS category_code,c.employee_visible,i.claim_access,i.claim_user_ids,EXISTS(SELECT 1 FROM item_claim_recipients p WHERE p.item_id=i.id AND (p.user_id IS NULL OR p.user_id=?)) AS can_claim FROM items i JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id ORDER BY c.sort_order,s.sort_order,i.id").bind(user.id).all(),
    claimsStatement.all(),
    inventoryScope ? env.DB.prepare(`SELECT r.id,r.item_id,r.suggested_quantity,r.quantity,i.storage_location,r.status,r.created_at,i.name AS item_name,i.unit,
      w.quantity AS stock,COALESCE(w.held,0) AS held,i.safety_stock,s.name AS subcategory_name,c.name AS category_name,
      COALESCE(r.target_warehouse_id,1) AS target_warehouse_id,
      (SELECT GROUP_CONCAT(a.name||' '||b.available,' / ') FROM available_warehouse_inventory b JOIN warehouses a ON b.warehouse_id=a.id
        WHERE b.item_id=i.id AND COALESCE(r.target_warehouse_id,1)=1 AND b.warehouse_id<>1 AND b.available>0) AS transfer_options,
      (i.active AND s.active AND c.active) AS active
      FROM replenishments r JOIN items i ON i.id=r.item_id JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
      LEFT JOIN available_warehouse_inventory w ON w.item_id=i.id AND w.warehouse_id=COALESCE(r.target_warehouse_id,1)
      WHERE r.status IN ('draft','ordered') ORDER BY r.created_at DESC`).all() : Promise.resolve({ results: [] }),
    claimsScope ? env.DB.prepare("SELECT department_id,COALESCE(MAX(department_name),'未分配部门') AS department_name,COUNT(DISTINCT user_id) AS employees,SUM(quantity) AS total FROM claims WHERE status<>'deleted' GROUP BY department_id,CASE WHEN department_id IS NULL THEN department_name END ORDER BY total DESC").all() : Promise.resolve({ results: [] }),
    env.DB.prepare("SELECT id,name,code,employee_visible,sort_order,warehouse_id,generate_claim_qr FROM categories WHERE active=1 ORDER BY sort_order,id").all(),
    inventoryScope ? env.DB.prepare("SELECT s.id,s.category_id,s.name,s.sort_order,s.warehouse_id FROM subcategories s JOIN categories c ON c.id=s.category_id WHERE s.active=1 AND c.active=1 ORDER BY s.sort_order,s.id").all() : Promise.resolve({results:[]}),
    env.DB.prepare("SELECT name,department_id AS departmentId,department_name AS department FROM users WHERE user_id=?").bind(user.id).first(),
    env.DB.prepare("SELECT * FROM warehouses WHERE active=1 ORDER BY id").all(),
    inventoryScope ? env.DB.prepare(`WITH sources AS (
      SELECT other.warehouse_id,other.item_id,other.available AS quantity,
        ROW_NUMBER() OVER(PARTITION BY other.item_id ORDER BY other.available DESC,other.warehouse_id) AS rank
      FROM available_warehouse_inventory other JOIN items i ON i.id=other.item_id
      JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
      LEFT JOIN available_warehouse_inventory primary_bin ON primary_bin.item_id=other.item_id AND primary_bin.warehouse_id=1
      WHERE other.warehouse_id<>1 AND other.available>0 AND primary_bin.quantity=0
        AND i.active=1 AND s.active=1 AND c.active=1
    ) SELECT warehouse_id,item_id,quantity FROM sources WHERE rank=1 ORDER BY item_id`).all() : Promise.resolve({results:[]}),
    inventoryScope ? warehouseShortages(env.DB) : Promise.resolve({results:[]}),
    welcomeKitEligibility(env,identity),
    pendingWelcomeKit(env.DB,identity.id),
    inventoryScope ? inventoryWarehouseBalances(env.DB) : Promise.resolve({results:[]}),
  ]);
  return json({ user:{...user,...profile}, warehouses:warehouses.results, inventoryWarehouseBalances:stockByWarehouse.results, transferSuggestions:sources.results, warehouseShortages:shortages.results, categories:categories.results.filter((row) => inventoryScope || row.employee_visible), subcategories:subcategories.results, inventory:(inventory.results || []).filter((row) => inventoryScope || (row.employee_visible && row.active && row.can_claim)).map(({claim_user_ids,...row}) => inventoryScope ? {...row,claim_user_ids} : {...row,stock:row.primary_stock}), claims: claims.results || [], replenishments: replenishments.results || [], departments: departments.results || [], onboardingNeeded:kitEligibility==="new-hire",kitAdminAvailable:kitEligibility==="privileged",kitPending:Boolean(kitPending),demoClaimPreview:env.LOCAL_CLAIM_DEMO===true });
}

function inventoryWarehouseBalances(db) {
  return db.prepare(`SELECT a.item_id,a.warehouse_id,i.warehouse_id AS item_warehouse_id,a.quantity,a.held,a.available,
      (a.warehouse_id=1 OR EXISTS(SELECT 1 FROM warehouse_stock b WHERE b.warehouse_id=a.warehouse_id AND b.item_id=a.item_id)) AS stock_recorded,
      CASE WHEN a.warehouse_id=1 THEN COALESCE(l.name,i.storage_location) ELSE l.name END AS location_name
    FROM available_warehouse_inventory a JOIN items i ON i.id=a.item_id
    LEFT JOIN item_warehouse_locations p ON p.item_id=a.item_id AND p.warehouse_id=a.warehouse_id
    LEFT JOIN warehouse_locations l ON l.id=p.location_id
    WHERE a.warehouse_id=1 OR a.quantity<>0 OR a.held>0 OR a.warehouse_id=i.storage_warehouse_id
      OR p.location_id IS NOT NULL
      OR EXISTS(SELECT 1 FROM warehouse_stock b WHERE b.warehouse_id=a.warehouse_id AND b.item_id=a.item_id)
      OR EXISTS(SELECT 1 FROM replenishments r WHERE r.target_warehouse_id=a.warehouse_id AND r.item_id=a.item_id
        AND r.status IN ('draft','ordered'))
      OR (SELECT COUNT(*) FROM warehouses WHERE active=1 AND id<>1)=1
    ORDER BY a.item_id,a.warehouse_id`).all();
}

function warehouseShortages(db) {
  return db.prepare(`SELECT a.warehouse_id,w.name AS warehouse_name,a.item_id,i.name AS item_name,i.unit,a.available,
    EXISTS(SELECT 1 FROM replenishments r WHERE r.item_id=a.item_id AND r.target_warehouse_id=a.warehouse_id
      AND r.status IN ('draft','ordered')) AS pending
    FROM available_warehouse_inventory a JOIN warehouses w ON w.id=a.warehouse_id
    JOIN items i ON i.id=a.item_id JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
    WHERE a.warehouse_id<>1 AND a.quantity=0 AND i.active=1 AND s.active=1 AND c.active=1
      AND EXISTS(SELECT 1 FROM warehouse_stock b WHERE b.warehouse_id=a.warehouse_id AND b.item_id=a.item_id)
    ORDER BY w.name,i.name,i.id`).all();
}

async function ensureSeedData(db, categoriesOnly) {
  const row = await db.prepare("SELECT COUNT(*) AS count FROM categories").first();
  if (Number(row?.count || 0) > 0) return;
  const statements = [];
  for (const values of seedCatalog) statements.push(db.prepare("INSERT OR IGNORE INTO categories (id,name,code,sort_order,employee_visible,warehouse_id) VALUES (?,?,?,?,1,1)").bind(...values));
  for (const values of seedSubcategories) statements.push(db.prepare("INSERT OR IGNORE INTO subcategories (id,category_id,name,code,sort_order,warehouse_id) VALUES (?,?,?,?,?,1)").bind(...values));
  if (!categoriesOnly) {
    for (const values of seedItems) statements.push(db.prepare("INSERT OR IGNORE INTO items (id,subcategory_id,name,sku,unit,stock,safety_stock,warehouse_id,storage_warehouse_id) VALUES (?,?,?,?,?,?,?,1,1)").bind(...values));
  }
  await db.batch(statements);
}

class AdminRequired extends Error {}
class DeletedClaim extends Error {}
const legacyAdminScopes=["inventory","claims","review","settings"];
const adminScopes=[...legacyAdminScopes,"claim_supplement","toolkit_proxy"];
function ownerPermissions(assigned) {
  return assigned?.includes("toolkit_proxy") ? adminScopes : adminScopes.filter(scope=>scope!=="toolkit_proxy");
}
const canManage=(user,scope)=>user.role==="admin" && (user.source==="preview" || user.permissions?.includes(scope));

function requireAdmin(user,scope) {
  if (!canManage(user,scope)) throw new AdminRequired("没有此功能的管理权限");
}

function searchTerms(query) {
  return String(query ?? "").slice(0,120).normalize("NFKC").toLowerCase().trim().split(/\s+/).filter(Boolean).slice(0,12);
}

function searchSQL(terms, ...fields) {
  const text=fields.map(field=>`COALESCE(${field},'')`).join(" || ' ' || ");
  return terms.map(()=>`instr(lower(${text}),?)>0`).join(" AND ") || "1=1";
}

function isDingTalkClient(request,env) {
  return Boolean(env.LOCAL_REVIEW_NOTIFICATIONS) || /DingTalk/i.test(request.headers.get("user-agent")||"");
}

const directoryJobs=new WeakMap();

class DirectorySyncError extends Error {
  constructor(message,code) { super(message); this.code=code; }
}

async function directoryApi(token,path,body=null) {
  const url=new URL(path,"https://oapi.dingtalk.com");
  url.searchParams.set("access_token",token);
  for (let attempt=0;attempt<3;attempt++) {
    let response,data;
    try {
      response=await fetch(url,{method:body?"POST":"GET",signal:AbortSignal.timeout(8000),
        ...(body?{headers:{"content-type":"application/json"},body:JSON.stringify(body)}:{})});
      data=await response.json();
    } catch {
      if (attempt<2) { await new Promise(resolve=>setTimeout(resolve,500*(attempt+1))); continue; }
      throw new DirectorySyncError("钉钉通讯录接口暂时不可用");
    }
    const code=Number(data.errcode);
    if (response.ok && code===0) return data;
    if (attempt<2 && (response.status===429 || response.status>=500 || code===-1 || code===88 || code===90002)) {
      await new Promise(resolve=>setTimeout(resolve,800*(attempt+1)));
      continue;
    }
    if (response.status===403 || [88,50004,60011].includes(code)) {
      throw new DirectorySyncError("钉钉应用的通讯录权限不足，请核对部门信息和成员信息读取权限",code);
    }
    throw new DirectorySyncError("钉钉通讯录查询失败，请稍后重试",code);
  }
}

async function directoryMap(rows,fn) {
  const output=[];
  for (let i=0;i<rows.length;i+=6) output.push(...await Promise.all(rows.slice(i,i+6).map(fn)));
  return output;
}

async function fetchCompanyDirectory(env,incremental=false) {
  const token=await dingTalkAppToken(env,AbortSignal.timeout(8000));
  const scope=await directoryApi(token,"/auth/scopes");
  const roots=(scope.auth_org_scopes?.authed_dept||[]).map(String);
  const explicit=(scope.auth_user_scopes?.authed_user||[]).map(String);
  const wholeCompany=roots.includes("1");
  if (!roots.length && !explicit.length)
    throw new DirectorySyncError("此应用没有可读取的钉钉通讯录范围");
  const departments=new Map();
  const memberships=new Map();
  await directoryMap(wholeCompany?["1"]:[...new Set(roots)],async id=>{
    const {result}=await directoryApi(token,"/topapi/v2/department/get",{dept_id:Number(id),language:"zh_CN"});
    if (!result?.name) throw new DirectorySyncError("钉钉未返回授权部门名称");
    departments.set(id,{id,name:result.name,parentId:null,depth:0,order:0});
  });
  let pending=[...departments.keys()];
  if (wholeCompany) {
    let company=null;
    try { company=(await directoryApi(token,"/department/list?id=1&fetch_child=true")).department; }
    catch (error) { if (!(error instanceof DirectorySyncError)) throw error; }
    if (Array.isArray(company) && company.length) {
      for (const row of company) {
        const id=String(row.id);
        if (id==="1") continue;
        const parentId=String(row.parentid??row.parent_id);
        if (!row.name || !/^\d+$/.test(id) || !/^\d+$/.test(parentId) || id===parentId)
          throw new DirectorySyncError("钉钉返回的组织架构数据格式异常");
        departments.set(id,{id,name:row.name,parentId});
      }
      pending=[];
    }
  }
  while (pending.length) {
    const level=pending;
    pending=[];
    const children=await directoryMap(level,async id=>{
      const {result}=await directoryApi(token,"/topapi/v2/department/listsub",{dept_id:Number(id),language:"zh_CN"});
      if (!Array.isArray(result)) throw new DirectorySyncError("钉钉未返回完整的部门列表");
      return result.map(row=>({id:String(row.dept_id),name:row.name,parentId:id}));
    });
    for (const row of children.flat()) {
      if (!row.name || !/^\d+$/.test(row.id) || row.id===row.parentId) throw new DirectorySyncError("钉钉返回的组织架构数据格式异常");
      if (departments.has(row.id)) continue;
      departments.set(row.id,row);
      pending.push(row.id);
    }
  }
  const byParent=new Map();
  for (const department of departments.values()) {
    if (!byParent.has(department.parentId)) byParent.set(department.parentId,[]);
    byParent.get(department.parentId).push(department);
  }
  const ordered=[];
  function appendDepartments(parentId,depth=0) {
    for (const department of byParent.get(parentId)||[]) {
      ordered.push({...department,depth,order:ordered.length});
      appendDepartments(department.id,depth+1);
    }
  }
  appendDepartments(null);
  if (ordered.length!==departments.size) throw new DirectorySyncError("钉钉返回的组织架构缺少上级部门，保留上次同步结果");
  const byDepartment=await directoryMap([...departments.keys()],async id=>{
    const {result}=await directoryApi(token,"/topapi/user/listid",{dept_id:Number(id)});
    if (!Array.isArray(result?.userid_list)) throw new DirectorySyncError("钉钉未返回完整的成员列表");
    return [id,result.userid_list.map(String)];
  });
  for (const [departmentId,ids] of byDepartment) {
    for (const userId of ids) {
      if (!memberships.has(userId)) memberships.set(userId,new Set());
      memberships.get(userId).add(departmentId);
    }
  }
  for (const userId of explicit) if (!memberships.has(userId)) memberships.set(userId,new Set());
  const previous=new Map();
  if (incremental) {
    const {results}=await env.DB.prepare(`SELECT m.user_id,m.name,m.is_admin,m.hired_at,m.work_place,e.department_id
      FROM directory_members m LEFT JOIN directory_memberships e ON e.user_id=m.user_id`).all();
    for (const row of results) {
      if (!previous.has(row.user_id)) previous.set(row.user_id,{name:row.name,admin:row.is_admin,hiredAt:row.hired_at,workPlace:row.work_place,departmentIds:new Set()});
      if (row.department_id) previous.get(row.user_id).departmentIds.add(row.department_id);
    }
  }
  const users=await directoryMap([...memberships.keys()],async userId=>{
    const membership=memberships.get(userId);
    const cached=previous.get(userId);
    if (cached?.hiredAt && cached.workPlace!==null && cached.departmentIds.size===membership.size && [...membership].every(id=>cached.departmentIds.has(id)))
      return {userId,name:cached.name,admin:cached.admin,hiredAt:cached.hiredAt,workPlace:cached.workPlace};
    const {result}=await directoryApi(token,"/topapi/v2/user/get",{userid:userId,language:"zh_CN"});
    if (!result?.name) throw new DirectorySyncError("钉钉成员资料不完整，保留上次同步结果");
    for (const id of result.dept_id_list||[]) if (departments.has(String(id))) membership.add(String(id));
    return {userId,name:result.name,admin:Number(result.admin===true || result.admin==="true"),hiredAt:dingTalkHireTime(result.hired_date),workPlace:dingTalkWorkPlace(result)};
  });
  return {wholeCompany,departments:ordered,users,
    memberships:[...memberships].flatMap(([userId,departmentIds])=>[...departmentIds].map(departmentId=>[userId,departmentId]))};
}

export async function syncCompanyDirectory(env,incremental=false) {
  const db=env.DB;
  try {
    const snapshot=await fetchCompanyDirectory(env,incremental);
    await db.batch([
      db.prepare("DELETE FROM directory_memberships"),
      db.prepare("DELETE FROM directory_members"),
      db.prepare("DELETE FROM directory_departments"),
      db.prepare(`INSERT INTO directory_departments(id,parent_id,name,depth,sort_order)
        SELECT json_extract(value,'$.id'),json_extract(value,'$.parentId'),json_extract(value,'$.name'),
          json_extract(value,'$.depth'),json_extract(value,'$.order') FROM json_each(?)`).bind(JSON.stringify(snapshot.departments)),
      db.prepare(`INSERT INTO directory_members(user_id,name,is_admin,hired_at,work_place)
        SELECT json_extract(value,'$.userId'),json_extract(value,'$.name'),json_extract(value,'$.admin'),json_extract(value,'$.hiredAt'),json_extract(value,'$.workPlace')
        FROM json_each(?)`).bind(JSON.stringify(snapshot.users)),
      db.prepare(`INSERT INTO directory_memberships(user_id,department_id)
        SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]') FROM json_each(?)`).bind(JSON.stringify(snapshot.memberships)),
      db.prepare(`UPDATE directory_sync SET synced_at=CURRENT_TIMESTAMP,whole_company=?,last_error=NULL,
        full_synced_at=CASE WHEN ?=0 THEN CURRENT_TIMESTAMP ELSE full_synced_at END WHERE id=1`)
        .bind(Number(snapshot.wholeCompany),Number(incremental))
    ]);
  } catch (error) {
    const message=error instanceof DirectorySyncError ? error.message : "通讯录同步未完成，请稍后重试";
    await db.prepare("UPDATE directory_sync SET last_error=? WHERE id=1").bind(message).run();
  }
}

export async function refreshCompanyDirectory(env) {
  if (!env.DB || !env.DINGTALK_CLIENT_ID || !env.DINGTALK_CLIENT_SECRET || directoryJobs.has(env.DB)) return;
  const target=await env.DB.prepare(`SELECT synced_at IS NULL OR synced_at<datetime('now','-6 hours') AS due,
    full_synced_at IS NOT NULL AND full_synced_at>=datetime('now','-1 day') AS incremental FROM directory_sync WHERE id=1`).first();
  if (!target?.due || directoryJobs.has(env.DB)) return;
  const job=syncCompanyDirectory(env,Boolean(target.incremental)).finally(()=>directoryJobs.delete(env.DB));
  directoryJobs.set(env.DB,job);
  await job;
}


async function manageMemberAccess(request,env,user,url,ctx) {
  requireAdmin(user,"settings");
  if (user.source!=="dingtalk" || !env.DB) return json({error:"READ_ONLY",message:"需要连接公司成员数据库"},403);
  if (!isDingTalkClient(request,env)) return json({error:"DINGTALK_CLIENT_REQUIRED",message:"请在钉钉工作台打开领物台设置权限"},403);
  const db=env.DB;
  if (request.method==="POST") {
    const {action,userId,permissions,notifyReview=false,reset=false}=await request.json();
    if (action==="sync") {
      if (!env.DINGTALK_CLIENT_ID || !env.DINGTALK_CLIENT_SECRET)
        return json({error:"DINGTALK_NOT_CONFIGURED",message:"尚未配置钉钉通讯录应用凭据"},503);
      if (env.REGIONAL_DIRECTORY_REFRESH) {
        env.REGIONAL_DIRECTORY_REFRESH();
        return json({state:"syncing"},202);
      }
      if (!directoryJobs.has(db)) {
        const job=syncCompanyDirectory(env).catch(()=>{}).finally(()=>directoryJobs.delete(db));
        directoryJobs.set(db,job);
        ctx?.waitUntil?.(job);
      }
      return json({state:"syncing"},202);
    }
    if (userId===user.id || (env.LINGWU_OWNER_USER_ID && userId===env.LINGWU_OWNER_USER_ID))
      return json({error:"OWNER_PROTECTED",message:"当前账号和系统所有者的权限不可在此处修改"},409);
    if (typeof userId!=="string" || !Array.isArray(permissions) || permissions.some(scope=>!adminScopes.includes(scope)) ||
        typeof notifyReview!=="boolean" || typeof reset!=="boolean")
      return json({error:"INVALID_ACCESS",message:"请选择成员和有效权限"},400);
    if (env.LOCAL_REGION && !user.owner && (reset || permissions.some(scope=>!user.permissions.includes(scope))))
      return json({error:"REGION_GRANT_DENIED",message:"只能授予自己在本地区拥有的权限"},403);
    if (env.REGIONAL_PRODUCTION && !env.REGIONAL_MEMBERS(user).includes(userId))
      return json({error:"REGION_GRANT_DENIED",message:"此成员不在当前地区的授权范围"},403);
    const known=await db.prepare(`SELECT 1 FROM directory_members WHERE user_id=?
      UNION ALL SELECT 1 FROM users WHERE user_id=? AND hired_synced_at IS NOT NULL LIMIT 1`).bind(userId,userId).first();
    if (!known) return json({error:"MEMBER_UNKNOWN",message:"未查到该公司成员，请先同步钉钉通讯录"},404);
    if (reset) await db.prepare("DELETE FROM member_access WHERE user_id=?").bind(userId).run();
    else await db.prepare(`INSERT INTO member_access(user_id,permissions,notify_review,updated_by)
      VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET permissions=excluded.permissions,notify_review=excluded.notify_review,
      updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
      .bind(userId,JSON.stringify(adminScopes.filter(scope=>permissions.includes(scope))),Number(notifyReview&&permissions.includes("review")),user.id).run();
  }
  const q=(url.searchParams.get("q")||"").trim().slice(0,120);
  const terms=searchTerms(q);
  const department=(url.searchParams.get("department")||"").slice(0,32);
  const page=Math.max(1,Math.min(1000000,Number.parseInt(url.searchParams.get("page"),10)||1));
  const size=30;
  const meta=await db.prepare(`SELECT s.*,(SELECT COUNT(*) FROM directory_members) AS member_count,
    (SELECT COUNT(*) FROM directory_members d LEFT JOIN users u ON u.user_id=d.user_id
      WHERE COALESCE(d.hired_at,u.hired_at) IS NULL) AS missing_hire_dates
    FROM directory_sync s WHERE id=1`).first();
  const cte=`WITH RECURSIVE selected_department(id) AS (
    SELECT id FROM directory_departments WHERE id=?
    UNION ALL SELECT d.id FROM directory_departments d JOIN selected_department p ON d.parent_id=p.id
  ), members AS (
    SELECT d.user_id,d.name,d.is_admin,u.department_id,COALESCE(d.hired_at,u.hired_at) AS hired_at,
      COALESCE((SELECT group_concat(dep.name,' · ') FROM directory_memberships m
        JOIN directory_departments dep ON dep.id=m.department_id WHERE m.user_id=d.user_id),u.department_name) AS department_name
    FROM directory_members d LEFT JOIN users u ON u.user_id=d.user_id
    UNION ALL
    SELECT u.user_id,u.name,(u.role='admin'),u.department_id,u.hired_at,u.department_name FROM users u
    WHERE u.hired_synced_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM directory_members d WHERE d.user_id=u.user_id)
      AND (?=0 OR u.user_id=? OR EXISTS(SELECT 1 FROM member_access a WHERE a.user_id=u.user_id)
        OR EXISTS(SELECT 1 FROM app_admins a WHERE a.user_id=u.user_id))
  ), filtered AS (
    SELECT * FROM members u
    WHERE (${searchSQL(terms,"u.name","u.user_id","u.department_name")})
    AND (? IS NULL OR u.user_id IN (SELECT value FROM json_each(?)))
    AND (?=0 OR u.hired_at IS NULL)
    AND (?='' OR u.department_id IN (SELECT id FROM selected_department)
      OR EXISTS(SELECT 1 FROM directory_memberships m JOIN selected_department d ON d.id=m.department_id WHERE m.user_id=u.user_id))
    AND (?=0 OR u.user_id=? OR EXISTS(SELECT 1 FROM member_access a WHERE a.user_id=u.user_id AND json_array_length(a.permissions)>0)
      OR (NOT EXISTS(SELECT 1 FROM member_access a WHERE a.user_id=u.user_id)
        AND (u.is_admin OR EXISTS(SELECT 1 FROM app_admins a WHERE a.user_id=u.user_id))))
  )`;
  const permitted=env.REGIONAL_PRODUCTION ? JSON.stringify(env.REGIONAL_MEMBERS(user)) : null;
  const args=[department,env.LOCAL_REGION && user.owner ? 0 : meta.whole_company,user.id,...terms,permitted,permitted,Number(url.searchParams.get("missingHireDate")==="1"),department,
    Number(url.searchParams.get("authorized")==="1"),env.LINGWU_OWNER_USER_ID||""];
  const count=await db.prepare(cte+" SELECT COUNT(*) AS total FROM filtered").bind(...args).first();
  const effectivePage=Math.min(page,Math.max(1,Math.ceil(count.total/size)));
  const rows=(await db.prepare(cte+` SELECT u.user_id,u.name,u.department_name,u.is_admin,u.hired_at,a.permissions,a.notify_review,
    EXISTS(SELECT 1 FROM app_admins g WHERE g.user_id=u.user_id) AS legacy_admin
    FROM filtered u LEFT JOIN member_access a ON a.user_id=u.user_id
    ORDER BY (u.user_id=? OR u.name=?) DESC,(a.user_id IS NOT NULL) DESC,u.name,u.user_id LIMIT ? OFFSET ?`)
    .bind(...args,q,q,size,(effectivePage-1)*size).all()).results;
  const departments=(await db.prepare("SELECT id,name,depth FROM directory_departments ORDER BY sort_order").all()).results;
  return json({departments,total:count.total,page:effectivePage,size,
    directory:{syncedAt:meta.synced_at,wholeCompany:Boolean(meta.whole_company),memberCount:meta.member_count,missingHireDates:meta.missing_hire_dates,
      state:directoryJobs.has(db)?"syncing":meta.last_error?"error":meta.synced_at?"ready":"idle",error:meta.last_error},
    rows:rows.map(row=>{
      const protectedAccount=row.user_id===user.id || row.user_id===env.LINGWU_OWNER_USER_ID;
      return {...row,protected:protectedAccount,custom:row.permissions!==null,
        permissions:row.user_id===env.LINGWU_OWNER_USER_ID ? ownerPermissions(row.permissions!==null ? JSON.parse(row.permissions) : null) :
          row.permissions!==null ? JSON.parse(row.permissions) : row.is_admin||row.legacy_admin ? legacyAdminScopes : []};
    })});
}

const toolkitCode="welcome-kit";

function toolkitLines(ids,quantities={}) {
  return ids.map(itemId=>({itemId,quantity:quantities[itemId]??1}));
}

function regionalToolkitAccess(env,userId,onsite=false) {
  const office=env.LOCAL_ONBOARDING_LOCATE?.(userId);
  if (!office) return null;
  if (office.region===env.LOCAL_REGION || (onsite && !office.region)) return null;
  return json({error:"KIT_REGION_MISMATCH",message:office.region
    ?"请在办公地址所属地区申领入职工具包":"办公地址待确认，请扫描当地入职工具包二维码"},409);
}

async function toolkitStock(env,userId,warehouseId,lines,reviewing=false) {
  return (await env.DB.prepare(`SELECT w.item_id,${reviewing?"w.quantity":"w.available"} AS quantity
    FROM available_warehouse_inventory w JOIN items i ON i.id=w.item_id
    JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
    WHERE w.warehouse_id=? AND i.active=1 AND s.active=1 AND c.active=1 AND c.employee_visible=1
      AND w.item_id IN (SELECT value FROM json_each(?))
      AND EXISTS(SELECT 1 FROM item_claim_recipients p WHERE p.item_id=i.id
        AND (p.user_id IS NULL OR p.user_id=?))`).bind(warehouseId,JSON.stringify(lines.map(line=>line.itemId)),userId).all()).results;
}

async function desktopPickupPlan(env,user,code,requestedWarehouse,reviewing=false,legacyLocationId=null,verifiedTestInvite=false) {
  const db=env.DB;
  const kit=code==="welcome-kit";
  let eligibility=null;
  let ids=null;
  let kitLines=null;
  let warehouseId=requestedWarehouse??1;
  if (kit) {
    eligibility=await welcomeKitEligibility(env,user,reviewing||verifiedTestInvite);
    if (!["new-hire","privileged"].includes(eligibility)) return {error:welcomeKitDenied(eligibility)};
    const config=await findQr(env,user,"welcome-kit");
    const wrongRegion=regionalToolkitAccess(env,user.id);
    if (wrongRegion && !reviewing) return {error:wrongRegion};
    if (config?.deleted || (config && !["welcome-kit","custom-items"].includes(config.target)))
      return {error:json({error:"KIT_DISABLED",message:"入职工具包已暂停领取，请联系行政"},409)};
    warehouseId=config?.warehouse_id??1;
    ids=config?.target==="custom-items" ? qrWithItems(config).itemIds :
      (await db.prepare("SELECT id FROM items WHERE sku IN ('OFF-001','KIT-TISSUE','OFF-002')").all()).results.map(row=>row.id);
    if (!ids.length || (config?.target!=="custom-items" && ids.length!==3))
      return {error:json({error:"KIT_NOT_CONFIGURED",message:"工具包尚未配置完整"},409)};
    kitLines=toolkitLines(ids,env.LOCAL_REGION ? qrWithItems(config)?.itemQuantities : undefined);
  } else if (!(await db.prepare("SELECT 1 FROM categories WHERE code=? AND active=1 AND employee_visible=1").bind(code).first())) {
    return {error:json({error:"INVALID_CATEGORY",message:"此分类未开放领用"},403)};
  }
  if (!Number.isSafeInteger(warehouseId) || warehouseId<1 || !(await claimWarehouse(env,warehouseId)))
    return {error:json({error:"INVALID_WAREHOUSE",message:"请选择有效出库仓"},400)};
  const stock=(await db.prepare(`SELECT i.id AS item_id,${reviewing?"w.quantity":"w.available"} AS quantity
    FROM available_warehouse_inventory w JOIN items i ON i.id=w.item_id
    JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
    WHERE w.warehouse_id=? AND i.active=1 AND s.active=1 AND c.active=1 AND c.employee_visible=1
    AND EXISTS(SELECT 1 FROM item_claim_recipients p WHERE p.item_id=i.id AND (p.user_id IS NULL OR p.user_id=?))
    AND (CASE WHEN ?=1 THEN i.id IN (SELECT value FROM json_each(?)) ELSE c.code=? END)`)
    .bind(warehouseId,user.id,Number(kit),JSON.stringify(ids||[]),code).all()).results;
  return {warehouseId,locationId:legacyLocationId,ids,stock,eligibility,kitLines};
}

function validDesktopLines(lines) {
  return Array.isArray(lines) && lines.length>0 && lines.length<=50
    && lines.every(row=>Number.isSafeInteger(row?.itemId)&&row.itemId>0&&Number.isSafeInteger(row.quantity)&&row.quantity>0)
    && new Set(lines.map(row=>row.itemId)).size===lines.length;
}

function validateDesktopStock(plan,lines) {
  const expected=plan.kitLines && new Map(plan.kitLines.map(line=>[line.itemId,line.quantity]));
  if (expected && (lines.length!==expected.size || lines.some(row=>row.quantity!==expected.get(row.itemId))))
    return json({error:"KIT_INCOMPLETE",message:"请按一整份工具包提交"},400);
  const stock=new Map(plan.stock.map(row=>[row.item_id,row.quantity]));
  if (lines.some(row=>row.quantity>(stock.get(row.itemId)??0)))
    return json({error:"INSUFFICIENT_STOCK",message:"部分物品已不可领或库存不足"},409);
  return null;
}

async function qrApprovalPlan(env,user,code,warehouseId,locationId,reviewing=false) {
  const lookup=new URL("https://lingwutai.invalid/api/claim-qrs");
  lookup.searchParams.set("code",code);
  const response=await claimQrAdmin(new Request(lookup),env,user,lookup,reviewing);
  if (!response.ok) return {error:response};
  const {qr,balances}=await response.json();
  const target=qr?.target||code;
  const actualWarehouse=qr?.warehouse_id??1;
  if ((warehouseId!=null && warehouseId!==actualWarehouse) ||
      !(await claimWarehouse(env,actualWarehouse))) return {error:qrPickupChanged()};
  const kit=code==="welcome-kit" || target==="welcome-kit";
  let ids=null;
  if (kit) {
    ids=target==="custom-items" ? qrWithItems(await findQr(env,user,code)).itemIds :
      (await env.DB.prepare("SELECT id FROM items WHERE sku IN ('OFF-001','KIT-TISSUE','OFF-002')").all()).results.map(row=>row.id);
    if (!ids.length || (target!=="custom-items" && ids.length!==3))
      return {error:json({error:"KIT_NOT_CONFIGURED",message:"工具包尚未配置完整"},409)};
  }
  return {warehouseId:actualWarehouse,locationId:reviewing ? locationId??null : null,stock:balances,ids,
    kitLines:ids ? toolkitLines(ids,env.LOCAL_REGION && target==="custom-items" ? qrWithItems(await findQr(env,user,code)).itemQuantities : undefined) : null,
    categoryCode:kit?"welcome-kit":target,qrTarget:target,limits:target==="custom-items"?qr.itemQuantities:null};
}

function validateClaimPlan(plan,lines) {
  if (plan.limits && lines.some(row=>row.quantity>(plan.limits[row.itemId]??100)))
    return json({error:"QR_QUANTITY_LIMIT",message:"有物品超过二维码的领用数量上限"},409);
  return validateDesktopStock(plan,lines);
}

async function submitQrClaim(request,env,user,url) {
  const {qrCode,warehouseId,locationId,requestKey,lines,note,itemId,quantity}=await request.json();
  if (!env.DB || user.source!=="dingtalk") return json({error:"READ_ONLY",message:"请使用钉钉账号提交申领"},403);
  if (typeof qrCode!=="string" || !qrCode || qrCode.length>150)
    return json({error:"QR_REQUIRED",message:"请先扫描现场领用二维码"},400);
  const plan=await qrApprovalPlan(env,user,qrCode,warehouseId,locationId);
  if (plan.error) return plan.error;
  const selected=url.pathname==="/api/claims/welcome-kit" && plan.ids && Number.isSafeInteger(quantity) ?
    (env.LOCAL_REGION && quantity===1 ? plan.kitLines : plan.ids.map(id=>({itemId:id,quantity}))) :
    url.pathname==="/api/claims" ? [{itemId,quantity}] : lines;
  return queueClaimReview(env,user,url.origin,{categoryCode:plan.categoryCode,warehouseId:plan.warehouseId,lines:selected,requestKey,note,qrCode},plan);
}

async function desktopClaims(request,env,user,url) {
  if (!env.DB || user.source!=="dingtalk") return json({error:"READ_ONLY",message:"需使用已登录的钉钉账号"},403);
  const db=env.DB;
  if (request.method==="GET" && !url.searchParams.has("category")) {
    const mine=url.searchParams.get("scope")==="mine";
    if (!mine) requireAdmin(user,"review");
    const filter=mine?["r.user_id=?"]:[`(r.toolkit_batch_key IS NULL OR r.id=(SELECT min(b.id) FROM desktop_claim_requests b WHERE b.toolkit_batch_key=r.toolkit_batch_key))`];
    const args=mine?[user.id]:[];
    const status=url.searchParams.get("status");
    const id=Number(url.searchParams.get("id"));
    const warehouse=Number(url.searchParams.get("warehouse"));
    const kind=url.searchParams.get("kind");
    const wait=Number(url.searchParams.get("wait"));
    const q=(url.searchParams.get("q")||"").trim().slice(0,100);
    if ((!mine || user.role==="admin") && url.searchParams.has("after")) {
      const after=Math.max(0,Number(url.searchParams.get("after"))||0);
      const summary=await db.prepare(`SELECT COUNT(CASE WHEN id>? THEN 1 END) AS total,
        COALESCE(MAX(CASE WHEN id>? THEN id END),0) AS latest,COUNT(*) AS pending
        FROM desktop_claim_requests WHERE status='pending' AND (?=0 OR user_id=?)`)
        .bind(after,after,Number(mine),user.id).first();
      return json(summary);
    }
    if (Number.isSafeInteger(id) && id>0) { filter.push("r.id=?"); args.push(id); }
    if (Number.isSafeInteger(warehouse) && warehouse>0) { filter.push("r.warehouse_id=?"); args.push(warehouse); }
    if (kind==="kit") filter.push("r.category_code='welcome-kit'");
    if (kind==="ordinary") filter.push("r.category_code<>'welcome-kit'");
    if (status==="pending") filter.push("r.status='pending'");
    if (status==="processed") filter.push("r.status<>'pending'");
    if (mine && status==="closed") filter.push("r.status='rejected'");
    if (wait===2 || wait===24) {
      filter.push("r.status='pending' AND r.created_at<=datetime('now',?)");
      args.push("-"+wait+" hours");
    }
    if (q) {
      const terms=searchTerms(q);
      filter.push(searchSQL(terms,"r.user_name","r.department_name","r.id","'#' || r.id",
        "(SELECT group_concat(i.name || ' ' || COALESCE(i.sku,''),' ') FROM json_each(r.lines) j JOIN items i ON i.id=json_extract(j.value,'$.itemId'))"));
      args.push(...terms);
    }
    const where=filter.join(" AND ");
    const size=20;
    const {total}=await db.prepare(`SELECT COUNT(*) AS total FROM desktop_claim_requests r WHERE ${where}`).bind(...args).first();
    const pages=Math.max(1,Math.ceil(total/size));
    const page=Math.min(pages,Math.max(1,Number.parseInt(url.searchParams.get("page"),10)||1));
    const rows=(await db.prepare(`SELECT r.id,(r.user_id=?) AS self_request,r.user_name,r.department_name,r.category_code,r.status,r.note,r.review_note,r.reviewed_at,r.created_at,
      r.toolkit_batch_key,r.toolkit_proxy_name,
      (SELECT count(*) FROM desktop_claim_requests b WHERE b.toolkit_batch_key=r.toolkit_batch_key) AS toolkit_batch_count,
      (SELECT group_concat(b.user_name,'、') FROM desktop_claim_requests b WHERE b.toolkit_batch_key=r.toolkit_batch_key) AS toolkit_members,
      r.notice_status,r.hold_until,r.cancelled_at,w.name AS warehouse_name,w.address AS warehouse_address,l.name AS location_name,
      (SELECT COUNT(*) FROM claim_review_deliveries d WHERE d.request_id=r.id AND d.state='accepted') AS notified_count,
      (SELECT COUNT(*) FROM claim_review_deliveries d WHERE d.request_id=r.id AND d.state='failed') AS notice_failed_count,
      (SELECT COUNT(*) FROM dingtalk_todos t WHERE t.kind='review' AND t.business_key=CAST(r.id AS TEXT)
        AND t.task_id IS NOT NULL AND t.done=0) AS todo_open_count,
      (SELECT COUNT(*) FROM dingtalk_todos t WHERE t.kind='review' AND t.business_key=CAST(r.id AS TEXT)
        AND t.last_error IS NOT NULL AND t.done=0) AS todo_retry_count,
      CASE WHEN r.category_code='welcome-kit' THEN '入职工具包' ELSE COALESCE(c.name,q.name,'普通申领') END AS category_name,
      ${safeBulkClaimSQL} AS bulk_allowed,
      (SELECT json_group_array(json_object('name',COALESCE(i.name,'未知物品'),'quantity',json_extract(j.value,'$.quantity'),'unit',i.unit))
        FROM json_each(r.lines) j LEFT JOIN items i ON i.id=json_extract(j.value,'$.itemId')) AS items
      FROM desktop_claim_requests r JOIN warehouses w ON w.id=r.warehouse_id
      LEFT JOIN warehouse_locations l ON l.id=r.location_id LEFT JOIN categories c ON c.code=r.category_code
      LEFT JOIN claim_qrs q ON q.code=r.pickup_qr_code WHERE ${where}
      ORDER BY (r.status='pending') DESC,CASE WHEN r.status='pending' THEN r.id END,r.id DESC LIMIT ? OFFSET ?`)
      .bind(user.id,...args,size,(page-1)*size).all()).results;
    const canReviewOthers=canManage(user,"review");
    return json({total,page,pages,rows:rows.map(row=>({...row,
      toolkit_members:mine?null:row.toolkit_members,
      can_review:row.status==="pending" && (canReviewOthers || (!env.LOCAL_REGION && row.self_request && user.role==="admin")),
      items:JSON.parse(row.items).map(item=>({...item,quantity:item.quantity*(mine?1:row.toolkit_batch_count||1)}))}))});
  }
  if (!isDingTalkClient(request,env)) return json({error:"DINGTALK_CLIENT_REQUIRED",message:"请从钉钉工作台打开领物台"},403);
  // Direct category requests share the same access, reservation and review checks on all devices.
  const mobile=/Android|iPhone|iPad|HarmonyOS|Mobile/i.test(request.headers.get("user-agent")||"");
  const draft=request.method==="POST" ? await request.json() : null;
  if (mobile && (request.method==="GET"?url.searchParams.get("category"):draft?.categoryCode)==="welcome-kit")
    return json({error:"KIT_SCAN_REQUIRED",message:"入职工具包请按原有流程申领"},403);
  if (request.method==="GET") {
    const plan=await desktopPickupPlan(env,user,url.searchParams.get("category"),Number(url.searchParams.get("warehouse"))||1);
    if (plan.error) return plan.error;
    return json({warehouseId:plan.warehouseId,stock:plan.stock,kitCount:plan.ids?.length??null,
      ...(env.LOCAL_REGION && plan.kitLines ? {kitLines:plan.kitLines} : {})});
  }
  return queueClaimReview(env,user,url.origin,draft);
}

const safeBulkClaimSQL=`(r.category_code<>'welcome-kit' AND NOT EXISTS (
  SELECT 1 FROM json_each(r.lines) j WHERE NOT EXISTS(
    SELECT 1 FROM items i JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
    WHERE i.id=j.value->>'itemId' AND (c.code='office' OR c.name='公司日常消耗')
  )
))`;

async function queueClaimReview(env,user,origin,draft,qrPlan=null) {
  const db=env.DB;
  const {categoryCode,warehouseId,lines,requestKey,note:rawNote}=draft;
  const qrCode=qrPlan ? draft.qrCode : null;
  const note=typeof rawNote==="string"?rawNote.trim():"";
  if (!validDesktopLines(lines) || typeof categoryCode!=="string" || !categoryCode ||
      typeof requestKey!=="string" || !/^[\w-]{8,100}$/.test(requestKey) || note.length>500)
    return json({error:"INVALID_CLAIM",message:"请选择物品并检查申领数量"},400);
  const sorted=lines.map(({itemId,quantity})=>({itemId,quantity})).sort((a,b)=>a.itemId-b.itemId);
  const payload=JSON.stringify(sorted);
  const existing=()=>db.prepare("SELECT id,category_code,warehouse_id,lines,note,status,notice_status,pickup_qr_code FROM desktop_claim_requests WHERE user_id=? AND request_key=?").bind(user.id,requestKey).first();
  const matches=row=>row.category_code===categoryCode && row.warehouse_id===warehouseId && row.lines===payload && row.note===note && row.pickup_qr_code===qrCode;
  const previous=await existing();
  if (previous) {
    if (!matches(previous))
      return json({error:"REQUEST_CONFLICT",message:"申请内容已变化"},409);
    return json({id:previous.id,status:previous.status,noticeStatus:previous.notice_status});
  }
  const employee=await db.prepare("SELECT name,department_id,department_name FROM users WHERE user_id=?").bind(user.id).first();
  if (!employee?.department_id || !employee.department_name || employee.department_name==="未分配部门")
    return json({error:"DEPARTMENT_UNAVAILABLE",message:"未同步钉钉部门，请重新登录或联系管理员"},409);
  const plan=qrPlan||await desktopPickupPlan(env,user,categoryCode,warehouseId);
  if (plan.error) return plan.error;
  const invalid=validateClaimPlan(plan,sorted);
  if (invalid) return invalid;
  const selfReview=env.LOCAL_REGION?canManage(user,"review"):user.role==="admin";
  if (env.LOCAL_REGION && !selfReview && !await db.prepare(`SELECT 1 FROM member_access
    WHERE notify_review=1 AND user_id<>? AND EXISTS(SELECT 1 FROM json_each(permissions) WHERE value='review') LIMIT 1`).bind(user.id).first()) {
    return json({error:"NO_REGION_REVIEWER",message:"该地区尚未配置接收通知的审批人，请联系行政"},409);
  }
  let result;
  try {
    result=await db.prepare(`INSERT INTO desktop_claim_requests(user_id,user_name,department_id,department_name,request_key,warehouse_id,category_code,location_id,lines,note,pickup_qr_code,pickup_qr_target,hold_until,self_review_requested,toolkit_snapshot)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,datetime('now','+1 day'),?,? WHERE (?<>'welcome-kit' OR (
      NOT EXISTS(SELECT 1 FROM welcome_kit_redemptions WHERE user_id=?)
      AND NOT EXISTS(SELECT 1 FROM desktop_claim_requests WHERE user_id=? AND category_code='welcome-kit' AND status='pending')))
    ON CONFLICT(user_id,request_key) DO NOTHING`)
    .bind(user.id,employee.name,employee.department_id,employee.department_name,requestKey,plan.warehouseId,categoryCode,plan.locationId,payload,note,qrCode,plan.qrTarget??null,Number(selfReview),Number(Boolean(env.LOCAL_REGION && categoryCode===toolkitCode)),categoryCode,user.id,user.id).run();
  } catch (error) {
    if (String(error.message).includes("STOCK_RESERVED"))
      return json({error:"INSUFFICIENT_STOCK",message:"可申领库存已变化，部分库存可能被待确认申请预占"},409);
    throw error;
  }
  const saved=await existing();
  if (!saved && categoryCode==="welcome-kit" && await receivedWelcomeKit(db,user.id)) return welcomeKitDenied("received");
  if (!saved) return json({error:"KIT_PENDING",message:"已有一份入职工具包申请待确认"},409);
  if (!matches(saved))
    return json({error:"REQUEST_CONFLICT",message:"申请内容已变化"},409);
  if (result.meta.changes) await queueReviewNotification(env,saved.id,origin);
  const fresh=await existing();
  return json({id:fresh.id,status:fresh.status,noticeStatus:fresh.notice_status});
}

function robotAccessToken(env) {
  return dingTalkAppToken({DINGTALK_CLIENT_ID:env.DINGTALK_ROBOT_APP_KEY,DINGTALK_CLIENT_SECRET:env.DINGTALK_ROBOT_APP_SECRET},
    AbortSignal.timeout(5000));
}

async function sendRobotDirect(env,accessToken,userIds,title,text) {
  const response=await fetch("https://api.dingtalk.com/v1.0/robot/oToMessages/batchSend",{method:"POST",signal:AbortSignal.timeout(5000),
    headers:{"content-type":"application/json","x-acs-dingtalk-access-token":accessToken},
    body:JSON.stringify({robotCode:env.DINGTALK_ROBOT_CODE,userIds,msgKey:"sampleMarkdown",msgParam:JSON.stringify({title,text})})});
  const result=await response.json();
  return {key:response.ok?result.processQueryKey:null,incomplete:Boolean(result.invalidStaffIdList?.length || result.flowControlledStaffIdList?.length)};
}

function dingTalkPanelLink(env,link) {
  if (env.LOCAL_REGION) link.searchParams.set("region",env.LOCAL_REGION);
  if (env.DINGTALK_CORP_ID) link.searchParams.set("corpid",env.DINGTALK_CORP_ID);
  const appLink=new URL("https://applink.dingtalk.com/page/link");
  appLink.searchParams.set("url",link.href);
  appLink.searchParams.set("target","panel");
  return appLink;
}

async function regionalToolkit(env,user) {
  const qr=qrWithItems(await findQr(env,user,toolkitCode));
  const items=qr?.target==="custom-items" ? toolkitLines(qr.itemIds,qr.itemQuantities) : [];
  const warehouse=await claimWarehouse(env,qr?.warehouse_id??1);
  const stock=new Map(warehouse ? (await toolkitStock(env,"",warehouse.id,items)).map(row=>[row.item_id,row.quantity]) : []);
  const details=items.map(line=>({...line,available:Math.max(0,stock.get(line.itemId)??0)}));
  const available=details.length ? Math.min(...details.map(line=>Math.floor(line.available/line.quantity))) : 0;
  const hasReviewer=Boolean(await env.DB.prepare(`SELECT 1 FROM member_access
    WHERE notify_review=1 AND EXISTS(SELECT 1 FROM json_each(permissions) WHERE value='review') LIMIT 1`).first());
  return {qr,warehouse,items:details,available,hasReviewer,autoPush:await toolkitAutoPushEnabled(env.DB),
    configured:Boolean(qr && !qr.deleted && warehouse && items.length)};
}

async function toolkitAutoPushEnabled(db) {
  return Boolean((await db.prepare("SELECT auto_push FROM toolkit_push_settings WHERE id=1").first())?.auto_push);
}

async function toolkitProxyOnly(env) {
  return Boolean(env.LOCAL_REGION && (await env.DB.prepare("SELECT proxy_only FROM toolkit_push_settings WHERE id=1").first())?.proxy_only);
}

async function toolkitProxy(request,env,user,url) {
  if (user.source!=="dingtalk" || !user.permissions?.includes("toolkit_proxy")) throw new AdminRequired("没有入职工具包代领权限");
  const db=env.DB;
  if (!await toolkitProxyOnly(env)) return json({error:"KIT_MODE",message:"当前地区未启用人事代领"},409);
  const kit=await regionalToolkit(env,user);
  const eligibleIds=env.LOCAL_TOOLKIT_PROXY_MEMBERS?.() ?? env.LOCAL_ONBOARDING_MEMBERS(user.id);
  const eligibleSet=new Set(eligibleIds);
  const production=env.REGIONAL_PRODUCTION;
  const members=production?"directory_members":"users";
  const details=production?`LEFT JOIN users u USING(user_id)
    LEFT JOIN directory_departments d ON d.id=(SELECT min(department_id) FROM directory_memberships WHERE user_id=m.user_id)`:"";
  const hired=production?"COALESCE(u.hired_at,m.hired_at)":"m.hired_at";
  const department=production?"COALESCE(u.department_name,d.name)":"m.department_name";
  const departmentId=production?"COALESCE(u.department_id,d.id)":"m.department_id";
  const roster=`SELECT m.user_id,m.name,${hired} AS hired_at,${department} AS department,${departmentId} AS department_id
    FROM ${members} m ${details} WHERE m.user_id IN (SELECT value FROM json_each(?)) AND ${hired} BETWEEN ? AND ?
    ORDER BY hired_at DESC,m.name`;
  const now=Date.now();
  const classify=async row=>{
    if (!row.department_id || !row.department) return {...row,status:"missing_department"};
    const status=await receivedWelcomeKit(db,row.user_id)?"received":await pendingWelcomeKit(db,row.user_id)?"pending":
      (await env.LOCAL_REGION_KIT_STATUS(row.user_id))||"ready";
    return {...row,status};
  };
  if (request.method==="GET") {
    const from=Date.parse((url.searchParams.get("from")||"")+"T00:00:00+08:00");
    const to=Date.parse((url.searchParams.get("to")||"")+"T23:59:59+08:00");
    const terms=searchTerms(url.searchParams.get("q"));
    const query=`SELECT * FROM (${roster}) WHERE ${searchSQL(terms,"name","department","user_id")} LIMIT 101`;
    const result=await db.prepare(query).bind(JSON.stringify(eligibleIds),Number.isFinite(from)?from:now-30*86400000,Number.isFinite(to)?Math.min(to,now):now,...terms).all();
    const names=new Map((await db.prepare("SELECT id,name,unit FROM items").all()).results.map(row=>[row.id,row]));
    const prefix=user.id+":";
    const history=await db.prepare(`SELECT min(id) AS id, count(*) AS count, status, min(created_at) AS created_at,
      max(reviewed_at) AS reviewed_at, max(review_note) AS review_note, group_concat(user_name,'、') AS recipients
      FROM desktop_claim_requests WHERE substr(toolkit_batch_key,1,length(?))=? AND length(toolkit_batch_key)=length(?)+36
      GROUP BY toolkit_batch_key,status ORDER BY min(id) DESC LIMIT 30`).bind(prefix,prefix,prefix).all();
    return json({rows:await Promise.all(result.results.slice(0,100).map(classify)),available:kit.available,history:history.results,
      warehouse:kit.warehouse?.name,configured:kit.configured,hasReviewer:kit.hasReviewer,
      items:kit.items.map(line=>({...names.get(line.itemId),...line})),limited:result.results.length>100});
  }
  const {userIds,key}=await request.json();
  if (!Array.isArray(userIds) || !userIds.length || userIds.length>20 || new Set(userIds).size!==userIds.length ||
      userIds.some(id=>typeof id!=="string" || !eligibleSet.has(id)) || !/^[\da-f-]{36}$/i.test(key||""))
    return json({error:"INVALID_RECIPIENT",message:"每批请选择 1 至 20 位本地区不同员工"},400);
  const group=user.id+":"+key;
  const previous=await db.prepare("SELECT min(id) AS id,count(*) AS count FROM desktop_claim_requests WHERE toolkit_batch_key=?").bind(group).first();
  if (previous.id) return json(previous);
  const found=await db.prepare(roster).bind(JSON.stringify(userIds),1,now).all();
  const people=await Promise.all(found.results.map(classify));
  if (people.length!==userIds.length || people.some(row=>row.status!=="ready"))
    return json({error:"KIT_STATUS_CHANGED",message:"名单中有人已申领或资料有变，请刷新名单"},409);
  if (!kit.configured || !kit.hasReviewer || kit.available<people.length)
    return json({error:"KIT_UNAVAILABLE",message:"请检查工具包配置、可用库存及接收通知的审批人"},409);
  const lines=JSON.stringify(kit.items.map(({itemId,quantity})=>({itemId,quantity})));
  const insert=`INSERT INTO desktop_claim_requests(user_id,user_name,department_id,department_name,request_key,warehouse_id,
    category_code,lines,note,hold_until,toolkit_snapshot,toolkit_batch_key,toolkit_proxy_name)
    VALUES (?,?,?,?,?,?,'welcome-kit',?,?,datetime('now','+1 day'),1,?,?)`;
  try {
    const statements=people.flatMap(row=>[
      db.prepare("INSERT INTO users(user_id,name,department_id,department_name,hired_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO NOTHING")
        .bind(row.user_id,row.name,row.department_id,row.department,row.hired_at),
      db.prepare(insert).bind(row.user_id,row.name,row.department_id,row.department,
        "proxy-"+key,kit.warehouse.id,lines,"人事统一代领",group,user.name),
    ]);
    statements.push(db.prepare(`DELETE FROM claim_review_deliveries WHERE request_id IN (
      SELECT id FROM desktop_claim_requests WHERE toolkit_batch_key=? AND id<>(SELECT min(id) FROM desktop_claim_requests WHERE toolkit_batch_key=?))`).bind(group,group));
    await db.batch(statements);
  } catch(error) {
    if (/STOCK_RESERVED|KIT_ALREADY_CLAIMED|KIT_PENDING|UNIQUE/.test(String(error.message)))
      return json({error:"KIT_STATUS_CHANGED",message:"库存或人员资格已变化，整批未提交，请刷新后重试"},409);
    throw error;
  }
  const saved=await db.prepare("SELECT min(id) AS id,count(*) AS count FROM desktop_claim_requests WHERE toolkit_batch_key=?").bind(group).first();
  await queueReviewNotification(env,saved.id,url.origin);
  return json(saved);
}

const toolkitHistoryFilter=`NOT EXISTS (SELECT 1 FROM welcome_kit_redemptions WHERE user_id=m.user_id)
  AND NOT EXISTS (SELECT 1 FROM claims WHERE user_id=m.user_id AND status IN ('completed','deleted')
    AND (pickup_qr_code='welcome-kit' OR request_key LIKE 'welcome:%'))
  AND NOT EXISTS (SELECT 1 FROM desktop_claim_requests WHERE user_id=m.user_id AND category_code='welcome-kit')`;

function regionalPushCandidates(env,actorId) {
  return env.LOCAL_ONBOARDING_MEMBERS(actorId).filter(id=>!env.LOCAL_REGION_KIT_STATUS(id,true));
}

export async function processRegionalToolkitAutoPush(env) {
  if (!env.LOCAL_REGION || await toolkitProxyOnly(env) || (!env.LOCAL_ONBOARDING_NOTIFICATIONS &&
    !(env.DINGTALK_ROBOT_CODE && env.DINGTALK_ROBOT_APP_KEY && env.DINGTALK_ROBOT_APP_SECRET)) ||
    !await toolkitAutoPushEnabled(env.DB)) return;
  const systemUser={id:"system",source:"dingtalk"};
  const kit=await regionalToolkit(env,systemUser);
  if (!kit.configured || !kit.hasReviewer || !kit.available) return;
  const now=Date.now(), start=newHireStart(now);
  const candidates=regionalPushCandidates(env);
  if (!candidates.length) return;
  const members=env.REGIONAL_PRODUCTION ? "directory_members" : "users";
  const {results}=await env.DB.prepare(`SELECT m.user_id FROM ${members} m LEFT JOIN onboarding_invites i USING(user_id)
    LEFT JOIN users u USING(user_id)
    WHERE m.user_id IN (SELECT value FROM json_each(?)) AND COALESCE(u.hired_at,m.hired_at) BETWEEN ? AND ?
      AND (${toolkitHistoryFilter})
      AND (i.user_id IS NULL OR (i.status IN ('failed','sending') AND i.updated_at<datetime('now','-5 minutes'))
        OR (i.test_expires_at IS NOT NULL AND i.test_expires_at<=?))
    ORDER BY m.hired_at,m.user_id`).bind(JSON.stringify(candidates),start,now,now).all();
  let sent=0;
  let token;
  const getToken=()=>token??=robotAccessToken(env);
  for (const {user_id} of results) {
    const response=await deliverOnboardingInvite(env,systemUser,user_id,kit.qr.name,env.PUBLIC_BASE_URL,start,now,getToken);
    if (response.ok && ++sent>=20) break;
  }
}

async function manageRegionalToolkit(request,env,user,url) {
  requireAdmin(user,"inventory");
  if (request.method==="GET") {
    const kit=await regionalToolkit(env,user);
    const {results:history}=await env.DB.prepare(`SELECT id,user_name,status,created_at,lines
      FROM desktop_claim_requests WHERE category_code='welcome-kit' ORDER BY id DESC LIMIT 100`).all();
    const {results:catalog}=await env.DB.prepare("SELECT id,name,sku,unit FROM items").all();
    const items=new Map(catalog.map(item=>[item.id,item]));
    return json({...kit,proxyOnly:await toolkitProxyOnly(env),items:kit.items.map(line=>({...items.get(line.itemId),...line})),
      history:history.map(row=>({...row,lines:JSON.parse(row.lines).map(line=>({...items.get(line.itemId),...line}))}))});
  }
  const {userId,assignment,enabled,name,warehouseId,itemIds,itemQuantities,autoPush}=await request.json();
  if (autoPush!==undefined) {
    if (await toolkitProxyOnly(env)) return welcomeKitDenied("proxy-only");
    if (typeof autoPush!=="boolean") return json({error:"INVALID_SETTING",message:"请选择自动推送的开关状态"},400);
    await env.DB.prepare("UPDATE toolkit_push_settings SET auto_push=? WHERE id=1").bind(Number(autoPush)).run();
    return json({ok:true,autoPush});
  }
  if (assignment!==undefined) {
    if (user.id!==env.LINGWU_OWNER_USER_ID) return json({error:"FORBIDDEN",message:"请由总管理员指定办公地区"},403);
    const result=env.LOCAL_ONBOARDING_ASSIGN?.(userId,assignment);
    return result ? json({ok:true}) : json({error:"INVALID_REGION",message:"请选择有效成员和办公地区"},400);
  }
  if (typeof enabled!=="boolean" || !await claimWarehouse(env,warehouseId))
    return json({error:"INVALID_WAREHOUSE",message:"请选择有效的领取位置"},400);
  const body=JSON.stringify({code:toolkitCode,target:"custom-items",name,warehouseId,itemIds,itemQuantities,enabled,action:"save-toolkit"});
  return claimQrAdmin(new Request(url,{method:"POST",body}),env,user,url);
}

async function manageOnboardingInvites(request,env,user,url) {
  requireAdmin(user,"inventory");
  if (!env.DB || user.source!=="dingtalk") return json({error:"READ_ONLY",message:"请在钉钉工作台打开领物台"},403);
  const db=env.DB;
  if (request.method==="POST" && await toolkitProxyOnly(env)) return welcomeKitDenied("proxy-only");
  const config=await findQr(env,user,"welcome-kit");
  const kit=env.LOCAL_REGION ? await regionalToolkit(env,user) : null;
  const title=kit ? config?.name || "入职工具包" : "入职工具包";
  const configured=kit?.configured ?? (!config?.deleted && (!config || ["welcome-kit","custom-items"].includes(config.target)));
  const pushReady=configured && (!kit || (kit.available>0 && kit.hasReviewer));
  const now=Date.now(), start=newHireStart(now);
  if (request.method==="GET") {
    const terms=searchTerms(url.searchParams.get("q"));
    const departmentSQL="COALESCE((SELECT GROUP_CONCAT(d.name,' / ') FROM directory_memberships dm JOIN directory_departments d ON d.id=dm.department_id WHERE dm.user_id=m.user_id),u.department_name)";
    const members=kit && !env.REGIONAL_PRODUCTION ? "(SELECT user_id,name,hired_at FROM users WHERE user_id IN (SELECT value FROM json_each(?)))" : "directory_members";
    const included=kit ? [JSON.stringify(regionalPushCandidates(env,user.id))] : [];
    const {results}=await db.prepare(`SELECT m.user_id,m.name,COALESCE(u.hired_at,m.hired_at) AS hired_at,
      ${departmentSQL} AS department,
      CASE WHEN EXISTS(SELECT 1 FROM welcome_kit_redemptions WHERE user_id=m.user_id)
        OR EXISTS(SELECT 1 FROM claims WHERE user_id=m.user_id AND status IN ('completed','deleted')
          AND (pickup_qr_code='welcome-kit' OR request_key LIKE 'welcome:%')) THEN 'claimed'
        WHEN EXISTS(SELECT 1 FROM desktop_claim_requests WHERE user_id=m.user_id AND category_code='welcome-kit' AND status='pending') THEN 'pending'
        WHEN i.status='sending' AND i.updated_at<datetime('now','-5 minutes') THEN 'failed'
        ELSE i.status END AS status,
      CASE WHEN i.status='sent' THEN i.code END AS sent_code,
      (SELECT CASE WHEN t.done=1 THEN 'completed' WHEN t.task_id IS NOT NULL THEN 'created'
        WHEN t.last_error IS NOT NULL THEN 'retrying' ELSE 'pending' END
        FROM dingtalk_todos t WHERE t.kind='toolkit' AND t.business_key=i.code AND t.user_id=i.user_id) AS todo_status
      FROM ${members} m LEFT JOIN users u USING(user_id) LEFT JOIN onboarding_invites i USING(user_id)
      WHERE COALESCE(u.hired_at,m.hired_at) BETWEEN ? AND ?
        ${kit && env.REGIONAL_PRODUCTION?"AND m.user_id IN (SELECT value FROM json_each(?))":""}
        ${kit ? "AND ("+toolkitHistoryFilter+")" : ""}
        AND (${searchSQL(terms,"m.name","m.user_id",departmentSQL)})
      ORDER BY hired_at DESC,m.name LIMIT 101`).bind(...(env.REGIONAL_PRODUCTION?[]:included),start,now,...(env.REGIONAL_PRODUCTION?included:[]),...terms).all();
    const rows=results.slice(0,100).map(({sent_code,...row})=>{
      const office=env.LOCAL_ONBOARDING_LOCATE?.(row.user_id);
      return {...row,office,pushable:pushReady && (!office || office.region===env.LOCAL_REGION) &&
        (!row.status || row.status==="failed"),
        ...(sent_code && env.LOCAL_ONBOARDING_NOTIFICATIONS ? {previewUrl:onboardingInviteUrl(env,url.origin,sent_code,row.user_id).href} : {})};
    });
    return json({title,configured,pushReady,rows,limited:results.length>100,simulation:Boolean(env.LOCAL_ONBOARDING_NOTIFICATIONS)});
  }
  if (!configured) return json({error:"KIT_NOT_CONFIGURED",message:"请先在领用二维码中启用入职工具包"},409);
  if (kit && !kit.hasReviewer) return json({error:"NO_REGION_REVIEWER",message:"请先设置接收通知的本地审批人"},409);
  if (kit && !kit.available) return json({error:"INSUFFICIENT_STOCK",message:"当前库存不足一份，请补齐后再推送"},409);
  const {userId,userIds}=await request.json();
  const validRecipient=id=>typeof id==="string" && id.length>0 && id.length<=128;
  if (userIds===undefined ? !validRecipient(userId) :
      !Array.isArray(userIds) || !userIds.length || userIds.length>20 ||
      !userIds.every(validRecipient) || new Set(userIds).size!==userIds.length)
    return json({error:"INVALID_RECIPIENT",message:"每批请选择 1–20 位不同的新人"},400);
  if (!env.LOCAL_ONBOARDING_NOTIFICATIONS && (!env.DINGTALK_ROBOT_CODE || !env.DINGTALK_ROBOT_APP_KEY || !env.DINGTALK_ROBOT_APP_SECRET))
    return json({error:"ROBOT_NOT_CONFIGURED",message:"钉钉机器人尚未配置"},503);
  let access;
  const getToken=()=>{
    if (!access) access=robotAccessToken(env);
    return access;
  };
  const send=id=>deliverOnboardingInvite(env,user,id,title,url.origin,start,now,getToken);
  if (userIds===undefined) return send(userId);
  const results=[];
  for (let offset=0;offset<userIds.length;offset+=5) {
    results.push(...await Promise.all(userIds.slice(offset,offset+5).map(async id=>{
      try {
        const response=await send(id);
        const data=await response.json();
        return {userId:id,ok:response.ok,error:data.error,message:data.message};
      } catch {
        return {userId:id,ok:false,error:"INVITE_SEND_FAILED",message:"推送未完成，请刷新状态后重试"};
      }
    })));
  }
  return json({results,simulation:Boolean(env.LOCAL_ONBOARDING_NOTIFICATIONS)});
}

export async function sendToolkitTestInvite(env,recipientName) {
  const {results}=await env.DB.prepare("SELECT user_id FROM users WHERE name=? LIMIT 2").bind(recipientName).all();
  if (results.length!==1) return json({error:"AMBIGUOUS_RECIPIENT",message:"收件人未唯一匹配"},409);
  const id=results[0].user_id;
  const recipient={id,source:"dingtalk",role:"employee"};
  const plan=await desktopPickupPlan(env,recipient,"welcome-kit",undefined,false,null,true);
  if (plan.error) return plan.error;
  const now=Date.now();
  return deliverOnboardingInvite(env,{id},id,"入职工具包",env.PUBLIC_BASE_URL,newHireStart(now),now,()=>robotAccessToken(env),true);
}

async function deliverOnboardingInvite(env,user,userId,title,origin,start,now,getToken,isTest=false) {
  const db=env.DB;
  const wrongRegion=regionalToolkitAccess(env,userId);
  if (wrongRegion) return wrongRegion;
  const otherStatus=env.LOCAL_REGION_KIT_STATUS?.(userId,true);
  if (otherStatus==="history") return json({error:"KIT_HISTORY_EXISTS",message:"该员工已有工具包申领记录"},409);
  if (otherStatus) return welcomeKitDenied(otherStatus);
  const recipient=env.LOCAL_REGION && !env.REGIONAL_PRODUCTION ? await db.prepare("SELECT hired_at FROM users WHERE user_id=?").bind(userId).first() :
    await db.prepare(`SELECT COALESCE(u.hired_at,m.hired_at) AS hired_at FROM directory_members m
      LEFT JOIN users u USING(user_id) WHERE m.user_id=?`).bind(userId).first();
  if (!isTest && (!recipient || !(recipient.hired_at>=start && recipient.hired_at<=now))) return welcomeKitDenied("ineligible");
  if (env.LOCAL_REGION) {
    const plan=await desktopPickupPlan(env,{id:userId,source:"dingtalk",role:"employee"},toolkitCode);
    if (plan.error) return plan.error;
    const invalid=validateDesktopStock(plan,plan.kitLines);
    if (invalid) return invalid;
  }
  const lock=await db.prepare(`INSERT INTO onboarding_invites(user_id,code,sent_by,status,test_expires_at)
    SELECT ?,?,?,'sending',?
    WHERE NOT EXISTS (SELECT 1 FROM welcome_kit_redemptions WHERE user_id=?)
      AND NOT EXISTS (SELECT 1 FROM claims WHERE user_id=? AND status IN ('completed','deleted')
        AND (pickup_qr_code='welcome-kit' OR request_key LIKE 'welcome:%'))
      AND NOT EXISTS (SELECT 1 FROM desktop_claim_requests WHERE user_id=? AND category_code='welcome-kit'
        AND (status='pending' OR ?=1))
    ON CONFLICT(user_id) DO UPDATE SET status='sending',sent_by=excluded.sent_by,
      code=CASE WHEN (onboarding_invites.test_expires_at IS NULL AND excluded.test_expires_at IS NULL)
        OR (onboarding_invites.test_expires_at>? AND excluded.test_expires_at IS NOT NULL)
        THEN onboarding_invites.code ELSE excluded.code END,
      test_expires_at=CASE WHEN onboarding_invites.test_expires_at>? AND excluded.test_expires_at IS NOT NULL
        THEN onboarding_invites.test_expires_at ELSE excluded.test_expires_at END,updated_at=CURRENT_TIMESTAMP
    WHERE onboarding_invites.status='failed'
      OR (onboarding_invites.status='sending' AND onboarding_invites.updated_at<datetime('now','-5 minutes'))
      OR (onboarding_invites.test_expires_at IS NOT NULL AND onboarding_invites.test_expires_at<=?)
    RETURNING code`).bind(userId,crypto.randomUUID(),user.id,isTest?now+86400000:null,userId,userId,userId,Number(Boolean(env.LOCAL_REGION)),now,now,now).first();
  if (!lock) {
    if (await receivedWelcomeKit(db,userId)) return welcomeKitDenied("received");
    if (await pendingWelcomeKit(db,userId))
      return json({error:"KIT_PENDING",message:"该员工已有一份入职工具包申请待确认"},409);
    if (env.LOCAL_REGION && await db.prepare("SELECT 1 FROM desktop_claim_requests WHERE user_id=? AND category_code='welcome-kit' LIMIT 1").bind(userId).first())
      return json({error:"KIT_HISTORY_EXISTS",message:"该员工已有工具包申领记录"},409);
    return json({error:"INVITE_EXISTS",message:"该新人已有领取通知，或通知正在发送"},409);
  }
  const link=onboardingInviteUrl(env,origin,lock.code,userId);
  const appLink=dingTalkPanelLink(env,link);
  const instructions=isTest?"这是一条验收提醒，链接仅本人可用，有效期 24 小时。提交后进入正式审批。":"请在入职 7 天内申领。管理员确认后可领取。";
  const text=`### ${title}\n\n${instructions}\n\n[查看入职工具包并申领](${env.LOCAL_ONBOARDING_NOTIFICATIONS?link:appLink})`;
  let sent=false;
  try {
    if (env.LOCAL_ONBOARDING_NOTIFICATIONS) {
      env.LOCAL_ONBOARDING_NOTIFICATIONS.push({userId,title,text,url:link.href});
      sent=true;
    } else {
      const result=await sendRobotDirect(env,await getToken(),[userId],title,text);
      sent=Boolean(result.key && !result.incomplete);
    }
  } catch {}
  await db.prepare("UPDATE onboarding_invites SET status=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?")
    .bind(sent?"sent":"failed",userId).run();
  return sent ? json({ok:true,simulation:Boolean(env.LOCAL_ONBOARDING_NOTIFICATIONS)}) :
    json({error:"INVITE_SEND_FAILED",message:"钉钉未确认接收这条通知，请稍后重试"},502);
}

function onboardingInviteUrl(env,origin,code,userId) {
  const link=new URL("/",env.PUBLIC_BASE_URL||origin);
  if (env.LOCAL_REGION) link.searchParams.set("region",env.LOCAL_REGION);
  link.searchParams.set("invite",code);
  const demo=env.LOCAL_ONBOARDING_DEMO_USERS?.[userId];
  if (demo) link.searchParams.set("demo",demo);
  return link;
}

async function redeemOnboardingInvite(request,env,user,url) {
  if (await toolkitProxyOnly(env)) return welcomeKitDenied("proxy-only");
  const db=env.DB, code=url.searchParams.get("code") || "";
  const invite=db&&user.source==="dingtalk"&&/^[a-f0-9-]{36}$/.test(code)
    ?await db.prepare(`SELECT i.test_expires_at FROM onboarding_invites i WHERE i.code=? AND i.user_id=? AND
      (i.status='sent' OR EXISTS(SELECT 1 FROM dingtalk_todos t WHERE t.kind='toolkit'
        AND t.business_key=i.code AND t.user_id=i.user_id AND t.task_id IS NOT NULL AND t.done=0))`)
      .bind(code,user.id).first():null;
  const testInvite=invite?.test_expires_at!=null;
  if (!invite || (testInvite && invite.test_expires_at<=Date.now()))
    return json({error:"INVITE_UNAVAILABLE",message:"此领取链接仅供收到通知的钉钉账号使用"},404);
  const config=await findQr(env,user,"welcome-kit");
  const title=env.LOCAL_REGION ? config?.name || "入职工具包" : "入职工具包";
  const recipient={...user,role:"employee"};
  const otherStatus=env.LOCAL_REGION_KIT_STATUS?.(user.id);
  if (await receivedWelcomeKit(db,user.id) || otherStatus==="received")
    return json({title,claimed:true});
  const current=await db.prepare(`SELECT id,status FROM desktop_claim_requests
    WHERE user_id=? AND category_code='welcome-kit' ORDER BY (status='pending') DESC,id DESC LIMIT 1`).bind(user.id).first();
  if (current?.status==="pending" || otherStatus==="pending") return json({title,pending:true,id:current?.status==="pending"?current.id:undefined});
  const plan=await desktopPickupPlan(env,recipient,"welcome-kit",undefined,false,null,testInvite);
  if (config?.deleted || (config && !["welcome-kit","custom-items"].includes(config.target)))
    return json({error:"KIT_DISABLED",message:"入职工具包已暂停领取，请联系行政"},409);
  if (plan.error) return plan.error;
  const lines=plan.kitLines;
  const unavailable=validateDesktopStock(plan,lines);
  const revision=JSON.stringify([plan.warehouseId,config?.location_id??null,config?.target||"welcome-kit",lines]);
  if (request.method==="POST") {
    const draftRevision=(await request.json().catch(()=>null))?.revision;
    if (draftRevision!==revision)
      return json({error:"KIT_CHANGED",message:"入职工具包配置已更新，请核对最新明细后再领取"},409);
    if (unavailable) return unavailable;
    const qrPlan=testInvite?{...plan,qrTarget:config?.target||"welcome-kit"}:
      await qrApprovalPlan(env,recipient,"welcome-kit",plan.warehouseId,plan.locationId);
    if (qrPlan.error) return qrPlan.error;
    const requestKey=current?.status==="rejected"?code+"-after-"+current.id:code;
    return queueClaimReview(env,recipient,url.origin,{qrCode:"welcome-kit",requestKey,warehouseId:plan.warehouseId,
      categoryCode:"welcome-kit",lines},qrPlan);
  }
  const warehouse=await claimWarehouse(env,plan.warehouseId);
  const {results:items}=await db.prepare(`SELECT i.id,i.name,i.unit FROM json_each(?) j
    JOIN items i ON i.id=j.value ORDER BY j.key`).bind(JSON.stringify(plan.ids)).all();
  return json({title,warehouse,location:null,items:items.map(item=>({...item,quantity:lines.find(line=>line.itemId===item.id).quantity})),available:!unavailable,revision});
}

async function reviewNotificationMessage(env,id,requestOrigin) {
  const db=env.DB;
  const row=await db.prepare(`SELECT r.user_name,r.department_name,r.lines,r.note,r.created_at,r.category_code,
    r.toolkit_batch_key,r.toolkit_proxy_name,
    w.name AS warehouse_name,w.address AS warehouse_address,l.name AS location_name,
    CASE WHEN r.category_code='welcome-kit' THEN '入职工具包' ELSE COALESCE(c.name,q.name) END AS category_name
    FROM desktop_claim_requests r JOIN warehouses w ON w.id=r.warehouse_id
    LEFT JOIN warehouse_locations l ON l.id=r.location_id LEFT JOIN categories c ON c.code=r.category_code
    LEFT JOIN claim_qrs q ON q.code=r.pickup_qr_code
    WHERE r.id=?`).bind(id).first();
  const items=(await db.prepare(`SELECT i.name,i.sku,i.unit,json_extract(j.value,'$.quantity') AS quantity
    FROM json_each(?) j JOIN items i ON i.id=json_extract(j.value,'$.itemId')`).bind(row.lines).all()).results;
  const clean=value=>String(value??"").replace(/[\r\n]/g," ").replace(/[\\[]<>*_~`#|]/g,char=>"\\"+char).trim();
  const submittedAt=new Intl.DateTimeFormat("zh-CN",{
    timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"
  }).format(new Date(row.created_at.replace(" ","T")+"Z"));
  const link=new URL("/",env.PUBLIC_BASE_URL||requestOrigin);
  if (env.LOCAL_REGION) link.searchParams.set("region",env.LOCAL_REGION);
  link.searchParams.set("view","approvals");
  link.searchParams.set("approval",String(id));
  const appLink=dingTalkPanelLink(env,link);
  const group=row.toolkit_batch_key ? (await db.prepare("SELECT count(*) AS total,group_concat(user_name,'、') AS names FROM desktop_claim_requests WHERE toolkit_batch_key=?").bind(row.toolkit_batch_key).first()) : null;
  const title=group?"入职工具包代领待确认":"物品申领待确认";
  const details=[
    ["申请编号","#"+id],...(group?[["代领人",row.toolkit_proxy_name],["领取人（"+group.total+" 人）",group.names]]:[["申请人",row.user_name],["部门",row.department_name]]),["提交时间",submittedAt],
    ...(env.LOCAL_REGION_NAME?[["领取地区",env.LOCAL_REGION_NAME]]:[]),
    ["申领分类",row.category_name||row.category_code],["出库仓",row.warehouse_name],["仓库地址",row.warehouse_address||"未登记"],
    ["用途",row.note||"未填写"],["状态","待确认"]
  ];
  const lines=items.map(item=>"- "+clean(item.name)+" "+(item.quantity*(group?.total||1))+" "+clean(item.unit)+(item.sku?" · SKU "+clean(item.sku):""));
  const text=`### ${title}\n\n${details.map(([label,value])=>"- **"+label+"** "+clean(value)).join("\n")}\n\n**申领明细（${items.length} 项）**\n${lines.join("\n")}\n\n[在钉钉打开领物台确认](${env.LOCAL_REVIEW_NOTIFICATIONS?link:appLink})`;
  return {title,text,appLink:appLink.href};
}

async function queueReviewNotification(env,id,origin,manual=false,selfUserId=null) {
  const db=env.DB;
  if (manual) {
    await db.prepare(`INSERT INTO claim_review_deliveries(request_id,user_id)
      SELECT r.id,m.user_id FROM desktop_claim_requests r JOIN member_access m ON m.user_id<>r.user_id
      WHERE r.id=? AND r.status='pending' AND m.notify_review=1 AND EXISTS(SELECT 1 FROM json_each(m.permissions) WHERE value='review')
      UNION ALL SELECT r.id,r.user_id FROM desktop_claim_requests r WHERE r.id=? AND r.status='pending'
        AND (r.self_review_requested=1 OR r.user_id=?)
      ON CONFLICT(request_id,user_id) DO UPDATE SET state='queued',due_at=CURRENT_TIMESTAMP,attempts=0
      WHERE claim_review_deliveries.state IN ('failed','cancelled')`).bind(id,id,selfUserId).run();
    await updateReviewNotificationStatus(db,id);
  }
  if (env.LOCAL_REVIEW_NOTIFICATIONS) await processReviewNotifications(env,origin,id);
  else if (!env.DINGTALK_ROBOT_CODE || !env.DINGTALK_ROBOT_APP_KEY || !env.DINGTALK_ROBOT_APP_SECRET)
    await db.prepare("UPDATE desktop_claim_requests SET notice_status='not_configured' WHERE id=? AND notice_status<>'no_recipients'").bind(id).run();
}

async function updateReviewNotificationStatus(db,id,simulation=false) {
  await db.prepare(`UPDATE desktop_claim_requests SET notice_at=CURRENT_TIMESTAMP,notice_status=(
    SELECT CASE WHEN COUNT(*)=0 THEN 'no_recipients'
      WHEN SUM(state='accepted')=COUNT(*) THEN ?
      WHEN SUM(state='accepted')>0 THEN 'partial'
      WHEN SUM(state='sending')>0 THEN 'sending'
      WHEN SUM(state='queued')>0 THEN 'pending'
      ELSE 'failed' END
    FROM claim_review_deliveries WHERE request_id=? AND state<>'cancelled'
  ) WHERE id=? AND status='pending'`).bind(simulation?"simulated":"sent",id,id).run();
}

export async function processReviewNotifications(env,origin=env.PUBLIC_BASE_URL,requestId=null) {
  if (!env.DB || !origin || (!env.LOCAL_REVIEW_NOTIFICATIONS &&
    (!env.DINGTALK_ROBOT_CODE || !env.DINGTALK_ROBOT_APP_KEY || !env.DINGTALK_ROBOT_APP_SECRET))) return;
  const db=env.DB;
  const {results}=await db.prepare(`SELECT d.request_id,d.user_id,r.user_id AS applicant_id FROM claim_review_deliveries d
    JOIN desktop_claim_requests r ON r.id=d.request_id
    WHERE r.status='pending' AND (? IS NULL OR d.request_id=?) AND d.due_at<=CURRENT_TIMESTAMP
      AND (d.state IN ('queued','sending') OR (d.state='failed' AND d.attempts<4))
    ORDER BY d.due_at,d.request_id LIMIT 10`).bind(requestId,requestId).all();
  let token;
  for (const {request_id:id,user_id:userId,applicant_id:applicantId} of results) {
    const job=await db.prepare(`UPDATE claim_review_deliveries SET state='sending',due_at=datetime('now','+5 minutes'),attempts=attempts+1
      WHERE request_id=? AND user_id=? AND due_at<=CURRENT_TIMESTAMP
        AND (state IN ('queued','sending') OR (state='failed' AND attempts<4))
        AND EXISTS(SELECT 1 FROM desktop_claim_requests WHERE id=? AND status='pending') RETURNING attempts`)
      .bind(id,userId,id).first();
    if (!job) continue;
    const recipient=applicantId===userId ? await isRecordedAdministrator(env,userId) :
      await db.prepare(`SELECT 1 FROM member_access WHERE user_id=? AND notify_review=1
        AND EXISTS(SELECT 1 FROM json_each(permissions) WHERE value='review')`).bind(userId).first();
    let state=recipient?"failed":"cancelled",key=null;
    if (recipient) {
      try {
        const message=await reviewNotificationMessage(env,id,origin);
        if (env.LOCAL_REVIEW_NOTIFICATIONS) {
          env.LOCAL_REVIEW_NOTIFICATIONS.push({id,userIds:[userId],...message});
          state="accepted";
        } else {
          token ||= robotAccessToken(env);
          const result=await sendRobotDirect(env,await token,[userId],message.title,message.text);
          if (result.key && !result.incomplete) { state="accepted"; key=result.key; }
        }
      } catch {}
    }
    await db.prepare(`UPDATE claim_review_deliveries SET state=?,process_key=?,due_at=datetime('now',?)
      WHERE request_id=? AND user_id=? AND state='sending' AND attempts=?`)
      .bind(state,key,"+"+(job.attempts**2)+" minutes",id,userId,job.attempts).run();
    await updateReviewNotificationStatus(db,id,Boolean(env.LOCAL_REVIEW_NOTIFICATIONS));
  }
}

async function isRecordedAdministrator(env,userId) {
  if (env.LINGWU_OWNER_USER_ID===userId) return true;
  const record=await env.DB.prepare(`SELECT CASE WHEN a.user_id IS NOT NULL THEN json_array_length(a.permissions)>0
    ELSE u.role='admin' OR EXISTS(SELECT 1 FROM app_admins WHERE user_id=u.user_id) END AS allowed
    FROM users u LEFT JOIN member_access a ON a.user_id=u.user_id WHERE u.user_id=?`).bind(userId).first();
  return Boolean(record?.allowed);
}

const activeDingTalkTodosSQL=`
  SELECT 'review' AS kind,CAST(r.id AS TEXT) AS business_key,d.user_id,COALESCE(r.toolkit_proxy_name,r.user_name) AS applicant,NULL AS due_at
  FROM desktop_claim_requests r
  JOIN claim_review_deliveries d ON d.request_id=r.id
  LEFT JOIN member_access a ON a.user_id=d.user_id
  LEFT JOIN users u ON u.user_id=d.user_id
  WHERE r.status='pending' AND d.state<>'cancelled' AND (
    (d.user_id<>r.user_id AND a.notify_review=1 AND EXISTS(SELECT 1 FROM json_each(a.permissions) WHERE value='review'))
    OR (d.user_id=r.user_id AND (d.user_id=? OR CASE WHEN a.user_id IS NOT NULL THEN json_array_length(a.permissions)>0
      ELSE u.role='admin' OR EXISTS(SELECT 1 FROM app_admins g WHERE g.user_id=d.user_id) END))
  )
  UNION ALL
  SELECT 'toolkit',i.code,i.user_id,NULL,
    COALESCE(i.test_expires_at,((COALESCE(u.hired_at,m.hired_at)+28800000)/86400000+7)*86400000-28800000)
  FROM onboarding_invites i LEFT JOIN users u USING(user_id) LEFT JOIN directory_members m USING(user_id)
  WHERE (i.status IN ('sent','failed') OR EXISTS(SELECT 1 FROM dingtalk_todos t
    WHERE t.kind='toolkit' AND t.business_key=i.code AND t.user_id=i.user_id AND t.done=0))
    AND (i.test_expires_at>? OR
    (i.test_expires_at IS NULL AND COALESCE(u.hired_at,m.hired_at) BETWEEN ? AND ?))
    AND NOT EXISTS(SELECT 1 FROM claim_qrs q WHERE q.code='welcome-kit' AND (q.deleted=1 OR q.target NOT IN ('welcome-kit','custom-items')))
    AND NOT EXISTS(SELECT 1 FROM welcome_kit_redemptions t WHERE t.user_id=i.user_id)
    AND NOT EXISTS(SELECT 1 FROM desktop_claim_requests r WHERE r.user_id=i.user_id AND r.category_code='welcome-kit'
      AND (r.status IN ('pending','approved') OR r.request_key=i.code OR instr(r.request_key,i.code||'-after-')=1))
    AND NOT EXISTS(SELECT 1 FROM claims c WHERE c.user_id=i.user_id AND c.status IN ('completed','deleted')
      AND (c.pickup_qr_code='welcome-kit' OR c.request_key LIKE 'welcome:%'))`;

async function requestDingTalkTodo(token,method,path,body) {
  const response=await fetch("https://api.dingtalk.com/v1.0/todo/users/"+path,{
    method,signal:AbortSignal.timeout(5000),
    headers:{"content-type":"application/json","x-acs-dingtalk-access-token":token},
    body:body===undefined?undefined:JSON.stringify(body)
  });
  const data=await response.json().catch(()=>({}));
  if (!response.ok) {
    const code=typeof data.code==="string"?data.code.replace(/[^a-z0-9._-]/gi,"").slice(0,100):"";
    const error=new Error("钉钉待办 HTTP "+response.status+(code?" "+code:""));
    error.missing=response.status===404||/taskNotExist|taskNotFound|todoNotExist/i.test(code);
    throw error;
  }
  return data;
}

function todoDetails(env,origin,job) {
  const link=new URL("/",origin);
  if (env.LOCAL_REGION) link.searchParams.set("region",env.LOCAL_REGION);
  if (job.kind==="toolkit") {
    link.searchParams.set("invite",job.business_key);
    return {link,subject:"入职工具包待申领",description:"打开领物台查看工具包并提交申领。"};
  }
  link.searchParams.set("view","approvals");
  link.searchParams.set("approval",job.business_key);
  const applicant=job.applicant?.trim()||"员工";
  return {link,subject:`${applicant}的物品申请待确认`,
    description:`${applicant}提交了物品申领，请在领物台内查看明细并处理。`};
}

export async function processDingTalkTodos(env,origin=env.PUBLIC_BASE_URL) {
  if (!env.DB || !origin || (!env.LOCAL_ONBOARDING_NOTIFICATIONS && (!env.DINGTALK_CLIENT_ID||!env.DINGTALK_CLIENT_SECRET))) return;
  const db=env.DB, now=Date.now();
  const scope=[env.LINGWU_OWNER_USER_ID??"",now,newHireStart(now),now];
  if (env.LOCAL_ONBOARDING_NOTIFICATIONS && env.LOCAL_REGION) {
    const {results}=await db.prepare(activeDingTalkTodosSQL).bind(...scope).all();
    const proxyOnly=await toolkitProxyOnly(env);
    const active=results.filter(row=>row.kind!=="toolkit" || (!proxyOnly &&
      env.LOCAL_ONBOARDING_LOCATE(row.user_id)?.region===env.LOCAL_REGION && !env.LOCAL_REGION_KIT_STATUS(row.user_id)));
    await db.batch([
      db.prepare("UPDATE dingtalk_todos SET done=1 WHERE done=0"),
      ...active.map(row=>db.prepare(`INSERT INTO dingtalk_todos(kind,business_key,user_id,task_id,done)
        VALUES (?,?,?,?,0) ON CONFLICT(kind,business_key,user_id) DO UPDATE SET done=0,task_id=excluded.task_id`)
        .bind(row.kind,row.business_key,row.user_id,"demo-"+row.kind+"-"+row.business_key+"-"+row.user_id)),
    ]);
    return;
  }
  const activeSql=env.REGIONAL_PRODUCTION ? `SELECT * FROM (${activeDingTalkTodosSQL}) t
    WHERE t.kind<>'toolkit' OR (t.user_id IN (SELECT value FROM json_each(?)) AND
      NOT EXISTS(SELECT 1 FROM toolkit_push_settings WHERE id=1 AND proxy_only=1))` : activeDingTalkTodosSQL;
  if (env.REGIONAL_PRODUCTION) scope.push(JSON.stringify(regionalPushCandidates(env)));
  const sourcePrefix=env.REGION_STRICT_ROLES ? "lw-"+env.LOCAL_REGION+"-" : null;
  await db.prepare(`INSERT OR IGNORE INTO dingtalk_todos(kind,business_key,user_id)
    SELECT kind,business_key,user_id FROM (${activeSql})`).bind(...scope).run();
  const {results}=await db.prepare(`WITH active AS (${activeSql})
    SELECT t.*,a.applicant,a.due_at,a.kind IS NOT NULL AS active
    FROM dingtalk_todos t LEFT JOIN active a USING(kind,business_key,user_id)
    WHERE t.done=0 AND t.next_attempt_at<=? AND (t.task_id IS NULL OR a.kind IS NULL)
    ORDER BY t.next_attempt_at,t.id LIMIT 8`).bind(...scope,now).all();
  let token;
  const memberIds=new Map();
  await Promise.all(results.map(async job=>{
    const locked=await db.prepare(`UPDATE dingtalk_todos SET next_attempt_at=?,attempts=attempts+1
      WHERE id=? AND done=0 AND next_attempt_at<=? RETURNING attempts`).bind(now+120000,job.id,now).first();
    if (!locked) return;
    let taskId=job.task_id;
    let unionId=job.union_id;
    try {
      if (job.active||unionId) {
        token??=dingTalkAppToken(env,AbortSignal.timeout(5000));
        const accessToken=await token;
        if (!unionId) {
          if (!memberIds.has(job.user_id))
            memberIds.set(job.user_id,dingTalkUserDetail(accessToken,job.user_id,AbortSignal.timeout(5000)));
          unionId=(await memberIds.get(job.user_id)).unionid;
          if (!unionId) throw new Error("钉钉通讯录没有该成员的 UnionID");
          await db.prepare("UPDATE dingtalk_todos SET union_id=? WHERE id=?").bind(unionId,job.id).run();
        }
        const path=encodeURIComponent(unionId)+"/tasks";
        const sourceId=sourcePrefix ? sourcePrefix+job.source_id : job.source_id;
        const findTask=()=>requestDingTalkTodo(accessToken,"GET",path+"/sources/"+sourceId)
          .catch(error=>{if (!error.missing) throw error; return null;});
        if (job.active) {
          const {link,subject,description}=todoDetails(env,origin,job);
          const target=dingTalkPanelLink(env,link).href;
          const payload={subject,description,sourceId,creatorId:unionId,executorIds:[unionId],
            isOnlyShowExecutor:true,detailUrl:{appUrl:target,pcUrl:target}};
          if (job.due_at) payload.dueTime=job.due_at;
          let task;
          try {
            task=await requestDingTalkTodo(accessToken,"POST",path+"?operatorId="+encodeURIComponent(unionId),payload);
          } catch (error) {
            task=await findTask().catch(()=>null);
            if (!task?.id) throw error;
          }
          taskId=task.id;
          if (!taskId) throw new Error("钉钉创建待办未返回任务编号");
        } else {
          taskId??=(await findTask())?.id??null;
          if (taskId) await requestDingTalkTodo(accessToken,"PUT",path+"/"+encodeURIComponent(taskId)+
            "?operatorId="+encodeURIComponent(unionId),{done:true}).catch(error=>{if (!error.missing) throw error;});
        }
      }
      await db.prepare(`UPDATE dingtalk_todos SET task_id=?,done=?,attempts=0,next_attempt_at=0,last_error=NULL
        WHERE id=? AND attempts=?`).bind(taskId,Number(!job.active),job.id,locked.attempts).run();
    } catch (error) {
      const message=error instanceof Error?error.message:"待办同步失败";
      await db.prepare("UPDATE dingtalk_todos SET next_attempt_at=?,last_error=? WHERE id=? AND attempts=?")
        .bind(Date.now()+Math.min(3600000,15000*2**Math.min(locked.attempts-1,8)),message.slice(0,180),job.id,locked.attempts).run();
    }
  }));
}

async function batchClaimReview(request,env,user) {
  requireAdmin(user,"review");
  if (!env.DB || user.source!=="dingtalk") return json({error:"READ_ONLY"},403);
  const {ids}=await request.json();
  if (!Array.isArray(ids) || !ids.length || ids.length>20 || new Set(ids).size!==ids.length ||
      ids.some(id=>!Number.isSafeInteger(id)||id<1))
    return json({error:"INVALID_REVIEW",message:"请选择 1–20 笔普通用品申领"},400);
  const results=[];
  for (const id of ids) {
    const eligible=await env.DB.prepare(`SELECT ${safeBulkClaimSQL} AS allowed FROM desktop_claim_requests r WHERE r.id=?`).bind(id).first();
    if (!eligible?.allowed) {
      results.push({id,ok:false,message:"该申请需要逐单确认"});
      continue;
    }
    const response=await reviewDesktopClaim(request,env,user,{id,action:"approve"});
    const data=await response.json();
    results.push({id,ok:response.ok,message:data.message});
  }
  return json({results});
}

async function reviewDesktopClaim(request,env,user,operation=null) {
  if (!env.DB || user.source!=="dingtalk") return json({error:"READ_ONLY"},403);
  const db=env.DB;
  const {id,action,note:rawNote}=operation??await request.json();
  if (action!=="withdraw" && (env.LOCAL_REGION || user.role!=="admin")) requireAdmin(user,"review");
  const note=typeof rawNote==="string"?rawNote.trim():"";
  if (!Number.isSafeInteger(id) || id<1 || !["approve","reject","notify","withdraw"].includes(action) || note.length>500 ||
      (action==="reject" && !note)) return json({error:"INVALID_REVIEW",message:"请选择待确认申请，拒绝时填写原因"},400);
  if (action==="withdraw") {
    const result=await db.prepare(`UPDATE desktop_claim_requests SET status='rejected',cancelled_at=CURRENT_TIMESTAMP,review_note='员工撤回'
      WHERE id=? AND user_id=? AND status='pending' AND toolkit_batch_key IS NULL`).bind(id,user.id).run();
    return result.meta.changes?json({ok:true,status:"withdrawn"}):json({error:"STALE_CLAIM",message:"申请已处理或不属于当前账号"},409);
  }
  const row=await db.prepare("SELECT * FROM desktop_claim_requests WHERE id=? AND status='pending'").bind(id).first();
  if (!row) return json({error:"STALE_CLAIM",message:"申请已处理，请刷新"},409);
  if (row.user_id!==user.id) requireAdmin(user,"review");
  if (row.toolkit_batch_key && action!=="notify") {
    const status=action==="approve"?"approved":"rejected";
    const update=db.prepare(`UPDATE desktop_claim_requests SET status=?,reviewed_by=?,review_note=?,reviewed_at=CURRENT_TIMESTAMP
      WHERE toolkit_batch_key=? AND status='pending'`).bind(status,user.id,note,row.toolkit_batch_key);
    try {
      const reserve=db.prepare(`INSERT INTO welcome_kit_redemptions(user_id,request_key)
        SELECT user_id,'bundle:desktop-'||id FROM desktop_claim_requests WHERE toolkit_batch_key=? AND status='pending'`).bind(row.toolkit_batch_key);
      const result=status==="approved" ? (await db.batch([reserve,update]))[1] : await update.run();
      return result.meta.changes?json({ok:true,status}):json({error:"STALE_CLAIM",message:"申请已处理，请刷新"},409);
    } catch(error) {
      if (/KIT_ALREADY_CLAIMED|UNIQUE|STOCK_RESERVED|INSUFFICIENT_STOCK|ITEM_CLAIM_DENIED|WAREHOUSE_ARCHIVED/.test(String(error.message)))
        return json({error:"KIT_STATUS_CHANGED",message:"库存或领取资格已变化，整批未扣库存"},409);
      throw error;
    }
  }
  if (action==="notify") {
    await queueReviewNotification(env,id,new URL(request.url).origin,true,user.id);
    return json({noticeStatus:(await db.prepare("SELECT notice_status FROM desktop_claim_requests WHERE id=?").bind(id).first()).notice_status});
  }
  const status=action==="approve"?"approved":"rejected";
  const update=db.prepare(`UPDATE desktop_claim_requests SET status=?,reviewed_by=?,review_note=?,reviewed_at=CURRENT_TIMESTAMP
    WHERE id=? AND status='pending'`).bind(status,user.id,note,id);
  if (status==="rejected") {
    const result=await update.run();
    return result.meta.changes?json({ok:true,status}):json({error:"STALE_CLAIM",message:"申请已处理，请刷新"},409);
  }
  const requester=await db.prepare(`SELECT u.user_id AS id,u.role,a.permissions,
    EXISTS(SELECT 1 FROM app_admins g WHERE g.user_id=u.user_id) AS legacy_admin
    FROM users u LEFT JOIN member_access a ON a.user_id=u.user_id WHERE u.user_id=?`).bind(row.user_id).first();
  const privileged=requester.id===env.LINGWU_OWNER_USER_ID || (requester.permissions===null ? requester.role==="admin"||requester.legacy_admin : JSON.parse(requester.permissions).length>0);
  const identity={...requester,role:privileged?"admin":"employee",source:"dingtalk"};
  const savedKit=row.toolkit_snapshot ? JSON.parse(row.lines) : null;
  const plan=savedKit ? {warehouseId:row.warehouse_id,locationId:row.location_id,categoryCode:toolkitCode,
    qrTarget:row.pickup_qr_target,kitLines:savedKit,
    stock:await toolkitStock(env,row.user_id,row.warehouse_id,savedKit,true)} :
    row.pickup_qr_code ? await qrApprovalPlan(env,identity,row.pickup_qr_code,row.warehouse_id,row.location_id,true) :
    await desktopPickupPlan(env,identity,row.category_code,row.warehouse_id,true,row.location_id);
  if (plan.error) return plan.error;
  if (plan.warehouseId!==row.warehouse_id || (plan.locationId??null)!==(row.location_id??null)) return qrPickupChanged();
  if (row.pickup_qr_code && (plan.qrTarget!==row.pickup_qr_target || plan.categoryCode!==row.category_code)) return qrPickupChanged();
  const invalid=validateClaimPlan(plan,JSON.parse(row.lines));
  if (invalid) return invalid;
  try {
    let result;
    if (row.category_code==="welcome-kit") {
      const reserve=db.prepare(`INSERT INTO welcome_kit_redemptions(user_id,request_key)
        SELECT ?,? WHERE EXISTS(SELECT 1 FROM desktop_claim_requests WHERE id=? AND status='pending')
        ON CONFLICT(user_id) DO NOTHING`).bind(row.user_id,"bundle:desktop-"+id,id);
      [,result]=await db.batch([reserve,update]);
    } else result=await update.run();
    return result.meta.changes?json({ok:true,status}):json({error:"STALE_CLAIM",message:"申请已处理，请刷新"},409);
  } catch(error) {
    if (/KIT_ALREADY_CLAIMED/.test(String(error.message))) return welcomeKitDenied("received");
    if (String(error.message).includes("QR_CHANGED")) return qrPickupChanged();
    if (/STOCK_RESERVED|INSUFFICIENT_STOCK|ITEM_CLAIM_DENIED|QR_LOCATION_ITEM|WAREHOUSE_ARCHIVED/.test(String(error.message)))
      return json({error:"INSUFFICIENT_STOCK",message:"库存或领用权限已变化，本次未扣库存"},409);
    throw error;
  }
}


async function warehouseAdmin(request, env, user) {
  requireAdmin(user,"inventory");
  if (!env.DB || user.source === "preview") {
    if (request.method !== "GET") return json({error:"READ_ONLY",message:"仓库写入需要测试库或正式数据库"},503);
    return json({warehouses:[{id:1,name:"一号仓",address:""},{id:2,name:"二号仓",address:""}],balances:previewBalances(env,user),transfers:env.LOCAL_METADATA?.transfers || []});
  }
  const db = env.DB;
  if (request.method === "GET") {
    const [warehouses,balances,transfers] = await Promise.all([
      db.prepare("SELECT * FROM warehouses WHERE active=1 ORDER BY id").all(),
      db.prepare("SELECT * FROM available_warehouse_inventory WHERE quantity<>0 OR held>0").all(),
      db.prepare(`SELECT t.*,s.name AS source_name,d.name AS destination_name,u.name AS actor_name
        FROM warehouse_transfers t JOIN warehouses s ON s.id=t.source_id JOIN warehouses d ON d.id=t.destination_id
        LEFT JOIN users u ON u.user_id=t.actor_id
        ORDER BY t.id DESC LIMIT 100`).all(),
    ]);
    return json({warehouses:warehouses.results,balances:balances.results,transfers:transfers.results});
  }
  const body = await request.json();
  if (body.action==="delete") {
    const id=body.id;
    if (!Number.isSafeInteger(id) || id<1) return json({error:"INVALID_WAREHOUSE",message:"请选择有效仓库"},400);
    if (id===1) return json({error:"DEFAULT_WAREHOUSE",message:"默认库存仓不可删除"},409);
    const result=await db.prepare(`UPDATE warehouses SET active=0 WHERE id=? AND active=1
      AND NOT EXISTS(SELECT 1 FROM warehouse_stock WHERE warehouse_id=? AND quantity<>0)
      AND NOT EXISTS(SELECT 1 FROM items WHERE storage_warehouse_id=warehouses.id AND active=1)
      AND NOT EXISTS(SELECT 1 FROM categories WHERE warehouse_id=warehouses.id AND active=1)
      AND NOT EXISTS(SELECT 1 FROM subcategories WHERE warehouse_id=warehouses.id AND active=1)
      AND NOT EXISTS(SELECT 1 FROM items WHERE warehouse_id=warehouses.id AND active=1)
      AND NOT EXISTS(SELECT 1 FROM claim_qrs WHERE warehouse_id=? AND deleted=0)
      AND NOT EXISTS(SELECT 1 FROM desktop_claim_requests WHERE warehouse_id=? AND status='pending')
      AND NOT EXISTS(SELECT 1 FROM replenishments WHERE target_warehouse_id=? AND status IN ('draft','ordered'))`).bind(id,id,id,id,id).run();
    if (result.meta.changes) return json({ok:true});
    const current=await db.prepare(`SELECT active,
       EXISTS(SELECT 1 FROM warehouse_stock WHERE warehouse_id=warehouses.id AND quantity<>0) AS has_stock,
       EXISTS(SELECT 1 FROM items WHERE storage_warehouse_id=warehouses.id AND active=1) AS has_locations,
       EXISTS(SELECT 1 FROM desktop_claim_requests WHERE warehouse_id=warehouses.id AND status='pending') AS has_pending,
       EXISTS(SELECT 1 FROM replenishments WHERE target_warehouse_id=warehouses.id AND status IN ('draft','ordered')) AS has_replenishment
       FROM warehouses WHERE id=?`).bind(id).first();
    if (!current?.active) return json({error:"NOT_FOUND",message:"仓库不存在或已删除"},404);
    return json({error:"WAREHOUSE_IN_USE",message:current.has_stock?"请先把该仓库存全部调出，再删除仓库":current.has_locations?"请先调整登记在该仓库的物品存放仓库":current.has_pending?"请先处理该仓库的待确认申请":current.has_replenishment?"请先处理该仓库的待补货单":"请先更换或删除仍使用该仓库的领用二维码"},409);
  }
  const {id,name,address} = body;
  if (typeof name !== "string" || !name.trim() || name.length > 80 || typeof address !== "string" || !address.trim() || address.length > 240) return json({error:"INVALID_WAREHOUSE",message:"请填写仓库名称和地址"},400);
  if (id) {
    const result=await db.prepare("UPDATE warehouses SET name=?,address=? WHERE id=? AND active=1").bind(name.trim(),address.trim(),id).run();
    if (!result.meta.changes) return json({error:"NOT_FOUND",message:"仓库不存在"},404);
  } else {
    const saved=await db.prepare("INSERT INTO warehouses(name,address) VALUES (?,?) ON CONFLICT(name) DO NOTHING").bind(name.trim(),address.trim()).run();
    if (!saved.meta.changes) return json({error:"DUPLICATE_WAREHOUSE",message:"该仓库名称已在使用或保留于历史记录，请换一个名称"},409);
  }
  return json({ok:true});
}

async function updateClaimAddresses(request,env,user) {
  requireAdmin(user,"claims");
  const {ids,warehouseName,address}=await request.json();
  if (!Array.isArray(ids) || !ids.length || ids.length>100 || ids.some((id)=>!Number.isSafeInteger(id)||id<1) ||
      typeof address!=="string" || !address.trim() || address.length>240 || typeof warehouseName!=="string" || warehouseName.length>80) {
    return json({error:"INVALID_ADDRESS",message:"请选择 1–100 张单据并填写实际出库地址"},400);
  }
  const name=warehouseName.trim(), location=address.trim();
  if (env.LOCAL_METADATA) {
    const rows=env.LOCAL_REFERENCE.claims.filter((row)=>ids.includes(row.id));
    for (const row of rows) { row.warehouse_address=location; if (name) row.warehouse_name=name; }
    return json({updated:rows.length});
  }
  if (!env.DB || user.source==="preview") return json({error:"READ_ONLY",message:"需要连接正式数据库"},503);
  const result=await env.DB.prepare("UPDATE claims SET warehouse_name=COALESCE(NULLIF(?,''),warehouse_name),warehouse_address=? WHERE status<>'deleted' AND id IN (SELECT value FROM json_each(?))").bind(name,location,JSON.stringify(ids)).run();
  return json({updated:result.meta.changes});
}

function previewBalances(env,user) {
  return env.LOCAL_METADATA?.balances || (env.LOCAL_REFERENCE || demoPayload(user)).inventory.map((item)=>({warehouse_id:1,item_id:item.id,quantity:item.stock}));
}

async function transferStock(request, env, user) {
  requireAdmin(user,"inventory");
  if (!env.LOCAL_METADATA && (!env.DB || user.source === "preview")) return json({error:"READ_ONLY",message:"仓库写入需要正式数据库"},503);
  const {itemId,sourceId,destinationId,quantity,requestKey,lines}=await request.json();
  if (lines!==undefined) return transferStockBatch(env,user,{sourceId,destinationId,requestKey,lines});
  if (![itemId,sourceId,destinationId,quantity].every((n)=>Number.isSafeInteger(n)&&n>0) || sourceId===destinationId || typeof requestKey!=="string" || !/^[\w-]{8,100}$/.test(requestKey)) return json({error:"INVALID_TRANSFER",message:"请选择不同仓库，并填写正整数数量"},400);
  if (sourceId===1 || destinationId!==1) return transferDirectionDenied();
  if (env.LOCAL_METADATA) {
    const local=env.LOCAL_METADATA;
    local.transfers ||= [];
    if (local.transfers.some((row)=>row.request_key===requestKey)) return json({ok:true,duplicate:true});
    local.balances ||= previewBalances(env,user);
    const source=local.balances.find((row)=>row.item_id===itemId&&row.warehouse_id===sourceId);
    if (![1,2].includes(destinationId) || !source || source.quantity<quantity) return json({error:"WAREHOUSE_STOCK",message:"调出仓库存不足或仓库无效"},409);
    let destination=local.balances.find((row)=>row.item_id===itemId&&row.warehouse_id===destinationId);
    if (!destination) { destination={item_id:itemId,warehouse_id:destinationId,quantity:0}; local.balances.push(destination); }
    source.quantity-=quantity;
    destination.quantity+=quantity;
    local.transfers.unshift({item_id:itemId,source_id:sourceId,destination_id:destinationId,quantity,request_key:requestKey,created_at:new Date().toISOString()});
    return json({ok:true});
  }
  try {
    const result=await env.DB.prepare("INSERT INTO warehouse_transfers(item_id,source_id,destination_id,quantity,actor_id,request_key) VALUES (?,?,?,?,?,?) ON CONFLICT(request_key) DO NOTHING").bind(itemId,sourceId,destinationId,quantity,user.id,requestKey).run();
    return json({ok:true,duplicate:!result.meta.changes});
  } catch (error) {
    if (!/WAREHOUSE_STOCK|FOREIGN KEY/.test(String(error.message))) throw error;
    return json({error:"WAREHOUSE_STOCK",message:"调出仓库存不足或仓库已变更，未完成调拨"},409);
  }
}

function transferDirectionDenied() {
  return json({error:"TRANSFER_DIRECTION",message:"仅支持从仓库调入办公室。仓库缺货请补货"},409);
}

async function transferStockBatch(env,user,{sourceId,destinationId,requestKey,lines}) {
  if (![sourceId,destinationId].every(n=>Number.isSafeInteger(n)&&n>0) || sourceId===destinationId ||
      typeof requestKey!=="string" || !/^[\w-]{8,100}$/.test(requestKey) ||
      !Array.isArray(lines) || !lines.length || lines.length>100 ||
      lines.some(row=>![row?.itemId,row?.quantity].every(n=>Number.isSafeInteger(n)&&n>0)) ||
      new Set(lines.map(row=>row.itemId)).size!==lines.length)
    return json({error:"INVALID_TRANSFER",message:"请选择不同仓库和 1–100 种物品，并填写正整数数量"},400);
  if (sourceId===1 || destinationId!==1) return transferDirectionDenied();
  if (!env.DB || user.source==="preview") return json({error:"READ_ONLY",message:"批量调拨需要连接库存数据库"},403);
  const payload=JSON.stringify(lines.map(({itemId,quantity})=>({itemId,quantity})).sort((a,b)=>a.itemId-b.itemId));
  const db=env.DB;
  try {
    const result=await db.prepare(`INSERT INTO warehouse_transfer_batches(request_key,source_id,destination_id,actor_id,lines)
      VALUES (?,?,?,?,?) ON CONFLICT(request_key) DO NOTHING`).bind(requestKey,sourceId,destinationId,user.id,payload).run();
    if (result.meta.changes) return json({ok:true,transferred:lines.length});
    const saved=await db.prepare("SELECT * FROM warehouse_transfer_batches WHERE request_key=?").bind(requestKey).first();
    if (saved.actor_id!==user.id || saved.source_id!==sourceId || saved.destination_id!==destinationId || saved.lines!==payload)
      return json({error:"REQUEST_CONFLICT",message:"调拨内容已变化，请重新确认"},409);
    return json({ok:true,duplicate:true,transferred:lines.length});
  } catch (error) {
    if (!/WAREHOUSE_STOCK|FOREIGN KEY/.test(String(error.message))) throw error;
    return json({error:"WAREHOUSE_STOCK",message:"部分物品库存不足或仓库已变更，整单未调拨"},409);
  }
}

async function warehouseLocations(request, env, user) {
  requireAdmin(user,"inventory");
  const local=env.LOCAL_METADATA;
  const db=user.source === "preview" ? null : env.DB;
  if (!db && !local) return json({error:"READ_ONLY",message:"需要连接库存数据库"},503);
  if (request.method === "GET") {
    if (local) return json({locations:local.locations,assignments:local.assignments});
    const [locations,assignments]=await Promise.all([
      db.prepare("SELECT l.* FROM warehouse_locations l JOIN warehouses w ON w.id=l.warehouse_id AND w.active=1 ORDER BY l.warehouse_id,l.name").all(),
      db.prepare("SELECT a.warehouse_id,a.item_id,a.location_id,l.name FROM item_warehouse_locations a JOIN warehouse_locations l ON l.id=a.location_id JOIN warehouses w ON w.id=a.warehouse_id AND w.active=1").all(),
    ]);
    return json({locations:locations.results,assignments:assignments.results});
  }
  const body=await request.json();
  const {warehouseId}=body;
  if (!Number.isSafeInteger(warehouseId) || warehouseId<1 || (local ? ![1,2].includes(warehouseId) : !(await db.prepare("SELECT id FROM warehouses WHERE id=? AND active=1").bind(warehouseId).first()))) return json({error:"INVALID_WAREHOUSE",message:"请选择有效仓库"},400);
  if (body.action==="register-warehouse") {
    const {itemIds}=body;
    if (!db) return json({error:"READ_ONLY",message:"需要连接库存数据库"},503);
    if (!Array.isArray(itemIds) || !itemIds.length ||
        itemIds.some(id=>!Number.isSafeInteger(id)||id<1) || new Set(itemIds).size!==itemIds.length)
      return json({error:"INVALID_ITEMS",message:"请选择有效物品"},400);
    const result=await db.prepare(`WITH selected AS (SELECT value AS id FROM json_each(?))
      UPDATE items SET storage_warehouse_id=?
      WHERE id IN (SELECT id FROM selected)
      AND EXISTS (SELECT 1 FROM warehouses WHERE id=? AND active=1)
      AND (SELECT COUNT(*) FROM selected x JOIN items i ON i.id=x.id)=?`)
      .bind(JSON.stringify(itemIds),warehouseId,warehouseId,itemIds.length).run();
    if (result.meta.changes!==itemIds.length)
      return json({error:"REGISTRATION_CHANGED",message:"所选物品或仓库已变化，请刷新后重试"},409);
    return json({ok:true,assigned:result.meta.changes});
  }
  if (body.action==="create") {
    const name=typeof body.name==="string" ? body.name.trim() : "";
    if (!name || name.length>120) return json({error:"INVALID_LOCATION",message:"请输入 1–120 字的仓库位置"},400);
    if (local) {
      if (local.locations.some((row)=>row.warehouse_id===warehouseId && row.name===name)) return json({error:"DUPLICATE_LOCATION",message:"该仓库已有同名位置"},409);
      local.nextLocationId=(local.nextLocationId || 0)+1;
      local.locations.push({id:local.nextLocationId,warehouse_id:warehouseId,name});
    } else {
      const result=await db.prepare("INSERT INTO warehouse_locations(warehouse_id,name) VALUES (?,?) ON CONFLICT(warehouse_id,name) DO NOTHING").bind(warehouseId,name).run();
      if (!result.meta.changes) return json({error:"DUPLICATE_LOCATION",message:"该仓库已有同名位置"},409);
    }
    return json({ok:true});
  }
  const {locationId,itemIds}=body;
  if (["rename","delete"].includes(body.action)) {
    if (!Number.isSafeInteger(locationId) || locationId<1) return json({error:"INVALID_LOCATION",message:"请选择库位"},400);
    const location=local ? local.locations.find((row)=>row.id===locationId&&row.warehouse_id===warehouseId) :
      await db.prepare("SELECT name FROM warehouse_locations WHERE id=? AND warehouse_id=?").bind(locationId,warehouseId).first();
    if (!location) return json({error:"INVALID_LOCATION",message:"该库位已不存在"},404);
    if (body.action==="delete") {
      if (local) {
        const used=warehouseId===1 ? env.LOCAL_REFERENCE.inventory.some((row)=>row.storage_location===location.name) :
          local.assignments.some((row)=>row.location_id===locationId);
        if (used) return json({error:"LOCATION_IN_USE",message:"请先将物品移到其他库位或清除位置"},409);
        local.locations=local.locations.filter((row)=>row.id!==locationId);
        local.assignments=local.assignments.filter((row)=>row.location_id!==locationId);
      } else {
        try {
          await db.prepare("DELETE FROM warehouse_locations WHERE id=? AND warehouse_id=?").bind(locationId,warehouseId).run();
        } catch (error) {
          if (!/LOCATION_IN_USE|FOREIGN KEY/.test(String(error.message))) throw error;
          return json({error:"LOCATION_IN_USE",message:"请先将物品移到其他库位或清除位置"},409);
        }
      }
      return json({ok:true});
    }
    const name=typeof body.name==="string" ? body.name.trim() : "";
    if (!name || name.length>120) return json({error:"INVALID_LOCATION",message:"请输入 1–120 字的库位名称"},400);
    if (local) {
      if (local.locations.some((row)=>row.warehouse_id===warehouseId&&row.id!==locationId&&row.name===name)) return json({error:"DUPLICATE_LOCATION",message:"该仓库已有同名库位"},409);
      if (warehouseId===1) for (const row of env.LOCAL_REFERENCE.inventory) if (row.storage_location===location.name) row.storage_location=name;
      for (const row of local.assignments) if (row.location_id===locationId) row.name=name;
      location.name=name;
    } else {
      try {
        await db.prepare("UPDATE warehouse_locations SET name=? WHERE id=? AND warehouse_id=?").bind(name,locationId,warehouseId).run();
      } catch (error) {
        if (!/UNIQUE/.test(String(error.message))) throw error;
        return json({error:"DUPLICATE_LOCATION",message:"该仓库已有同名库位"},409);
      }
    }
    return json({ok:true});
  }
  if (body.action!=="assign" || (locationId!==null && !Number.isSafeInteger(locationId)) || !Array.isArray(itemIds) || !itemIds.length || itemIds.length>200 ||
      itemIds.some((id)=>!Number.isSafeInteger(id)||id<1) || new Set(itemIds).size!==itemIds.length) return json({error:"INVALID_ASSIGNMENT",message:"请选择位置和 1–200 件物品"},400);
  const location=locationId===null ? {name:null} : local ? local.locations.find((row)=>row.id===locationId&&row.warehouse_id===warehouseId) :
    await db.prepare("SELECT name FROM warehouse_locations WHERE id=? AND warehouse_id=?").bind(locationId,warehouseId).first();
  if (!location) return json({error:"INVALID_LOCATION",message:"请选择该仓库的位置"},400);
  if (local) {
    if (itemIds.some((id)=>!env.LOCAL_REFERENCE.inventory.some((row)=>row.id===id))) return json({error:"INVALID_ITEM",message:"有物品不存在"},400);
    const ids=new Set(itemIds);
    local.assignments=local.assignments.filter((row)=>row.warehouse_id!==warehouseId || !ids.has(row.item_id));
    if (locationId!==null) local.assignments.push(...itemIds.map((id)=>({warehouse_id:warehouseId,item_id:id,location_id:locationId,name:location.name})));
    if (warehouseId===1) for (const row of env.LOCAL_REFERENCE.inventory) if (ids.has(row.id)) row.storage_location=location.name;
  } else {
    const ids=JSON.stringify(itemIds);
    await db.batch([
      locationId===null ? db.prepare("DELETE FROM item_warehouse_locations WHERE warehouse_id=? AND item_id IN (SELECT value FROM json_each(?))").bind(warehouseId,ids) :
        db.prepare("INSERT INTO item_warehouse_locations(warehouse_id,item_id,location_id) SELECT ?,value,? FROM json_each(?) WHERE 1 ON CONFLICT(warehouse_id,item_id) DO UPDATE SET location_id=excluded.location_id").bind(warehouseId,locationId,ids),
      ...(warehouseId===1 ? [db.prepare("UPDATE items SET storage_location=?,updated_at=CURRENT_TIMESTAMP WHERE id IN (SELECT value FROM json_each(?))").bind(location.name,ids)] : []),
    ]);
  }
  return json({ok:true,assigned:itemIds.length});
}

function qrWithItems(row) {
  if (!row) return null;
  return {...row,itemIds:JSON.parse(row.item_ids || "[]"),itemQuantities:JSON.parse(row.item_quantities || "{}")};
}

async function findQr(env,user,code) {
  if (env.LOCAL_METADATA) {
    const row=env.LOCAL_METADATA.qrs.find((entry)=>entry.code===code);
    return row ? {...row,location_name:env.LOCAL_METADATA.locations.find((location)=>location.id===row.location_id)?.name} : null;
  }
  if (!env.DB || user.source==="preview") return null;
  return env.DB.prepare("SELECT q.*,l.name AS location_name FROM claim_qrs q LEFT JOIN warehouse_locations l ON l.id=q.location_id WHERE q.code=?").bind(code).first();
}

function previewPickupItems(env,warehouseId,locationId) {
  if (warehouseId!==1) return env.LOCAL_METADATA.assignments.filter((row)=>row.warehouse_id===warehouseId&&row.location_id===locationId).map((row)=>row.item_id);
  const location=env.LOCAL_METADATA.locations.find((row)=>row.id===locationId);
  return location ? env.LOCAL_REFERENCE.inventory.filter((row)=>row.storage_location===location.name).map((row)=>row.id) : [];
}

async function claimQrAdmin(request, env, user, url, reviewing=false) {
  const local=env.LOCAL_METADATA;
  const db=user.source==="preview" ? null : env.DB;
  if (request.method==="GET" && url.searchParams.has("code")) {
    const code=url.searchParams.get("code");
    const row=await findQr(env,user,code);
    const target=row?.target || code;
    const archived=db && !["welcome-kit","custom-items"].includes(target) &&
      !(await db.prepare("SELECT id FROM categories WHERE code=? AND active=1 AND employee_visible=1").bind(target).first());
    const blockedCategory=db && target!==code &&
      await db.prepare("SELECT 1 FROM categories WHERE code=? AND (active=0 OR employee_visible=0)").bind(code).first();
    if (archived || blockedCategory || row?.deleted || (!row && (code.startsWith("qr-") || (db && code!==toolkitCode)))) return json({error:"QR_DISABLED",message:"此领用二维码不存在或已停用，请联系行政"},410);
    const kitEligibility=db && (code==="welcome-kit" || target==="welcome-kit") ? await welcomeKitEligibility(env,user,reviewing) : null;
    if (kitEligibility && !["new-hire","privileged"].includes(kitEligibility)) return welcomeKitDenied(kitEligibility);
    if (env.LOCAL_REGION && kitEligibility && !reviewing) {
      if (code!==toolkitCode) return json({error:"QR_DISABLED",message:"请扫描当地入职工具包二维码"},410);
      const wrongRegion=regionalToolkitAccess(env,user.id,true);
      if (wrongRegion) return wrongRegion;
    }
    const warehouseId=row?.warehouse_id??1;
    const qr=qrWithItems(row);
    if (qr) {
      qr.location_id=null;
      qr.location_name=null;
    }
    const itemScope=target==="custom-items" ? (qr?.itemIds||[]) : null;
    const balances=db ? (await db.prepare(`SELECT w.item_id,${reviewing?"w.quantity":"w.available"} AS quantity FROM available_warehouse_inventory w
      JOIN items i ON i.id=w.item_id JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
      WHERE w.warehouse_id=? AND i.active=1 AND s.active=1 AND c.active=1 AND c.employee_visible=1
      AND EXISTS(SELECT 1 FROM item_claim_recipients p WHERE p.item_id=i.id AND (p.user_id IS NULL OR p.user_id=?))
      AND (CASE ?
        WHEN 'custom-items' THEN i.id IN (SELECT value FROM json_each(?))
        WHEN 'welcome-kit' THEN i.sku IN ('OFF-001','KIT-TISSUE','OFF-002')
        ELSE c.code=? END)`).bind(warehouseId,user.id,target,JSON.stringify(itemScope||[]),target).all()).results :
      local ? env.LOCAL_REFERENCE.inventory
        .map(item=>({item_id:item.id,quantity:previewBalances(env,user).find((entry)=>entry.warehouse_id===warehouseId&&entry.item_id===item.id)?.quantity??0})) : null;
    const requiredKitCount=kitEligibility && itemScope ? itemScope.length : null;
    if (db && itemScope) {
      const allowed=new Set(balances.map(entry=>entry.item_id));
      qr.itemIds=itemScope.filter(id=>allowed.has(id));
      qr.itemQuantities=Object.fromEntries(Object.entries(qr.itemQuantities).filter(([id])=>allowed.has(Number(id))));
      delete qr.item_ids;
      delete qr.item_quantities;
    }
    return json({qr,balances,kitEligibility,requiredKitCount});
  }
  requireAdmin(user,"inventory");
  if (request.method==="GET") {
    const rows=local ? local.qrs.map(row=>({...row,location_name:local.locations.find(location=>location.id===row.location_id)?.name})) : db ? (await db.prepare(`SELECT q.*,l.name AS location_name,
      EXISTS(SELECT 1 FROM categories c WHERE (c.code=q.code OR c.code=q.target) AND c.active=0) AS category_archived
      FROM claim_qrs q LEFT JOIN warehouse_locations l ON l.id=q.location_id ORDER BY q.name,q.code`).all()).results : [];
    return json({rows:rows.map(qrWithItems)});
  }
  if (!local && !db) return json({error:"READ_ONLY",message:"二维码写入需要正式数据库"},503);
  const {code,name,target,warehouseId,locationId= null,action,itemIds=[],itemQuantities,enabled}=await request.json();
  const saveToolkit=Boolean(env.LOCAL_REGION && action==="save-toolkit" && code===toolkitCode &&
    target==="custom-items" && typeof enabled==="boolean" && warehouseId!=null);
  if (action==="save-toolkit" && !saveToolkit) return json({error:"INVALID_QR",message:"工具包配置无效"},400);
  if (code!=null && (typeof code!=="string" || !code || code.length>150)) return json({error:"INVALID_QR",message:"二维码编号无效"},400);
  const existing=code ? await findQr(env,user,code) : null;
  if (db && code && !existing && code!==toolkitCode)
    return json({error:"INVALID_QR",message:"此二维码不存在，请先在大类中生成申领二维码"},404);
  const isOpenCategory=async (key)=>local ? env.LOCAL_REFERENCE.categories.some((row)=>row.code===key&&row.employee_visible) :
    Boolean(await db.prepare("SELECT id FROM categories WHERE code=? AND active=1 AND employee_visible=1").bind(key).first());
  if (action==="restore") {
    if (!existing) return json({error:"INVALID_QR",message:"未找到此二维码"},404);
    if (!existing.deleted) return json({ok:true,code});
    if (db && (await db.prepare("SELECT 1 FROM categories WHERE code=? AND active=0").bind(code).first()))
      return json({error:"INVALID_QR_TARGET",message:"二维码关联的分类已删除"},409);
    if (db && existing.warehouse_id && !(await db.prepare("SELECT 1 FROM warehouses WHERE id=? AND active=1").bind(existing.warehouse_id).first()))
      return json({error:"INVALID_WAREHOUSE",message:"二维码关联的仓库已删除"},409);
    const category=local ? env.LOCAL_REFERENCE.categories.find((row)=>row.code===existing.target) :
      await db.prepare("SELECT name FROM categories WHERE code=? AND active=1").bind(existing.target).first();
    if (!category && !["welcome-kit","custom-items"].includes(existing.target)) return json({error:"INVALID_QR_TARGET",message:"二维码关联的分类已删除"},409);
    const restoredName=existing.name===code && existing.target===code ? (category?.name || "入职工具包") : existing.name;
    if (local) Object.assign(local.qrs.find((row)=>row.code===code),{deleted:0,name:restoredName});
    else await db.prepare("UPDATE claim_qrs SET deleted=0,name=? WHERE code=? AND deleted=1").bind(restoredName,code).run();
    return json({ok:true,code});
  }
  if (action==="delete") {
    if (!code || (!existing && code!=="welcome-kit" && !(await isOpenCategory(code)))) return json({error:"INVALID_QR",message:"二维码不存在"},404);
    if (local) {
      if (existing) local.qrs.find((row)=>row.code===code).deleted=1;
      else local.qrs.push({code,name:code,target:code,deleted:1});
    } else await db.prepare("INSERT INTO claim_qrs(code,name,target,deleted) VALUES (?,?,?,1) ON CONFLICT(code) DO UPDATE SET deleted=1").bind(code,code,code).run();
    return json({ok:true});
  }
  if (existing?.deleted && !saveToolkit) return json({error:"QR_DISABLED",message:"该二维码已删除，请新建二维码"},410);
  if (typeof name!=="string" || !name.trim() || name.length>80) return json({error:"INVALID_QR",message:"请填写 1–80 字的二维码名称"},400);
  if (action==="rename" && existing) {
    if (local) local.qrs.find((row)=>row.code===code).name=name.trim();
    else await db.prepare("UPDATE claim_qrs SET name=? WHERE code=? AND deleted=0").bind(name.trim(),code).run();
    return json({ok:true,code});
  }
  if (action==="rename" && (!code || code!==target || warehouseId!=null)) return json({error:"INVALID_QR",message:"二维码已变化，请刷新后重试"},409);
  if (typeof target!=="string" || !target || (warehouseId!=null && (!Number.isSafeInteger(warehouseId) || warehouseId<1))) return json({error:"INVALID_QR",message:"请选择领用方式和有效仓库"},400);
  if (target==="custom-items") {
    if ((saveToolkit || code===toolkitCode) && Array.isArray(itemIds) && itemIds.length>50) return json({error:"INVALID_QR_ITEMS",message:"整份工具包最多包含 50 种物品"},400);
    if (!Array.isArray(itemIds) || !itemIds.length || itemIds.some((id)=>!Number.isSafeInteger(id)||id<1) || new Set(itemIds).size!==itemIds.length) return json({error:"INVALID_QR_ITEMS",message:"请至少选择一种物品，并检查是否重复"},400);
    if (itemQuantities!==undefined && (!itemQuantities || typeof itemQuantities!=="object" || Array.isArray(itemQuantities) || Object.keys(itemQuantities).length!==itemIds.length || itemIds.some((id)=>!Number.isSafeInteger(itemQuantities[id]) || itemQuantities[id]<1 || itemQuantities[id]>100))) {
      return json({error:"INVALID_QR_QUANTITY",message:"每种物品的数量须为 1–100 的整数"},400);
    }
    const eligible=local ? env.LOCAL_REFERENCE.inventory.filter((row)=>itemIds.includes(row.id) && Number(row.active??1)===1 && env.LOCAL_REFERENCE.categories.some((c)=>c.id===row.category_id&&c.employee_visible)).length :
      (await db.prepare(`SELECT COUNT(*) AS total FROM items i JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
        WHERE i.id IN (SELECT value FROM json_each(?)) AND i.active=1 AND s.active=1 AND c.active=1 AND c.employee_visible=1`).bind(JSON.stringify(itemIds)).first()).total;
    if (eligible!==itemIds.length) return json({error:"INVALID_QR_ITEMS",message:"部分物品未开放领用，请刷新后重新选择"},409);
  } else if (target!=="welcome-kit" && !(existing?.target===target || await isOpenCategory(target))) return json({error:"INVALID_QR_TARGET",message:"请选择已开放领用的分类"},400);
  if (warehouseId!=null && !(local ? [1,2].includes(warehouseId) : await db.prepare("SELECT id FROM warehouses WHERE id=? AND active=1").bind(warehouseId).first())) return json({error:"INVALID_WAREHOUSE",message:"请选择有效仓库"},400);
  if (locationId!==null) {
    const actualWarehouse=warehouseId??1;
    const found=Number.isSafeInteger(locationId) && locationId>0 && (local ?
      local.locations.some((row)=>row.id===locationId&&row.warehouse_id===actualWarehouse) :
      await db.prepare("SELECT id FROM warehouse_locations WHERE id=? AND warehouse_id=?").bind(locationId,actualWarehouse).first());
    if (!found) return json({error:"INVALID_LOCATION",message:"请选择出库仓内的库位"},400);
    if (target==="custom-items") {
      const allowed=local?previewPickupItems(env,actualWarehouse,locationId):
        (await db.prepare("SELECT item_id FROM warehouse_pickup_items WHERE warehouse_id=? AND location_id=?").bind(actualWarehouse,locationId).all()).results.map(row=>row.item_id);
      if (itemIds.some(id=>!allowed.includes(id))) return json({error:"QR_LOCATION_ITEM",message:"部分已选物品未登记在该库位，请先调整库位或物品"},409);
    }
  }
  const key=code || "qr-"+crypto.randomUUID();
  const row={code:key,name:name.trim(),target,warehouse_id:warehouseId??null,location_id:locationId,item_ids:JSON.stringify(target==="custom-items"?itemIds:[]),item_quantities:JSON.stringify(target==="custom-items" ? itemQuantities ?? {} : {}),deleted:0};
  if (local) {
    local.qrs=local.qrs.filter((entry)=>entry.code!==key);
    local.qrs.push(row);
  } else {
    const values=[row.code,row.name,row.target,row.warehouse_id,row.item_ids,row.item_quantities,row.location_id];
    const update=action==="rename" ? "name=excluded.name" : "name=excluded.name,target=excluded.target,warehouse_id=excluded.warehouse_id,item_ids=excluded.item_ids,item_quantities=excluded.item_quantities,location_id=excluded.location_id";
    const result=await db.prepare("INSERT INTO claim_qrs(code,name,target,warehouse_id,item_ids,item_quantities,location_id,deleted) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET "+
      update+(saveToolkit?",deleted=excluded.deleted":" WHERE deleted=0")).bind(...values,Number(saveToolkit && !enabled)).run();
    if (!result.meta.changes) return json({error:"QR_DISABLED",message:"该二维码已删除，请新建二维码"},410);
  }
  return json({ok:true,code:key});
}

function qrPickupChanged() {
  return json({error:"QR_CHANGED",message:"二维码配置已变更，请重新扫码"},409);
}

async function claimWarehouse(env, warehouseId) {
  const id=warehouseId??1;
  if (!Number.isSafeInteger(id) || id<1) return null;
  return env.DB.prepare("SELECT id,name,address FROM warehouses WHERE id=? AND active=1").bind(id).first();
}

async function updateClaim(request, env, user, id) {
  requireAdmin(user,"claims");
  const { quantity, revision, reason } = await request.json();
  if (!Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(revision) ||
      typeof reason !== "string" || !reason.trim() || reason.length > 500) {
    return json({ error:"INVALID_EDIT", message:"请填写正整数数量和修改原因" },400);
  }
  if (user.source === "preview" || !env.DB) return json({ ok:true,id,quantity });
  try {
    const result = await env.DB.prepare(`UPDATE claims SET quantity=?,revision=revision+1,changed_by=?,change_reason=?,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND revision=? AND status='completed' AND supplement_key IS NULL
      AND (warehouse_id IS NULL OR EXISTS(SELECT 1 FROM warehouses WHERE id=warehouse_id AND active=1))`).bind(quantity,user.id,reason.trim(),id,revision).run();
    if (!result.meta.changes) return json({ error:"STALE_CLAIM",message:"单据已更新，请刷新后再修改" },409);
  } catch (error) {
    if (!String(error.message).includes("INSUFFICIENT_STOCK")) throw error;
    return json({ error:"INSUFFICIENT_STOCK",message:"可用库存不足，无法增加领用数量" },409);
  }
  return json({ ok:true,id,quantity,revision:revision+1 });
}

async function stockMovements(url, env, user) {
  requireAdmin(user,"inventory");
  if (user.source === "preview" || !env.DB) return json({ rows:[] });
  const item = Number(url.searchParams.get("item"));
  if (!Number.isSafeInteger(item) || item < 1) return json({ error:"INVALID_ITEM" },400);
  const rows=await env.DB.prepare(`SELECT m.id AS id,m.stock_before,m.stock_after,m.source,m.source_id,m.reason,m.created_at AS created_at,
      COALESCE(u.name,m.actor_id) AS actor_name,COALESCE(w.name,r.warehouse_name,c.warehouse_name) AS warehouse_name,
      CASE WHEN r.id IS NOT NULL THEN 'RK-'||COALESCE((SELECT min(g.id) FROM replenishments g WHERE g.manual_receipt_key=r.manual_receipt_key),r.id) END AS receipt_document
    FROM inventory_movements m LEFT JOIN users u ON u.user_id=m.actor_id
    LEFT JOIN warehouse_stock_adjustments a ON m.source_id='warehouse-adjustment:'||a.id
    LEFT JOIN warehouses w ON w.id=a.warehouse_id
    LEFT JOIN replenishments r ON m.source='replenishment' AND m.source_id=CAST(r.id AS TEXT)
    LEFT JOIN claims c ON m.source IN ('claim','claim_edit','claim_delete') AND m.source_id=CAST(c.id AS TEXT)
    WHERE m.item_id=?
    UNION ALL SELECT t.id,NULL,NULL,'transfer',CAST(t.id AS TEXT),'调拨 '||t.quantity,t.created_at,
      COALESCE(u.name,t.actor_id),s.name||' → '||d.name,'DB-'||t.id
    FROM warehouse_transfers t JOIN warehouses s ON s.id=t.source_id JOIN warehouses d ON d.id=t.destination_id
    LEFT JOIN users u ON u.user_id=t.actor_id WHERE t.item_id=?
    ORDER BY created_at DESC,id DESC LIMIT 100`).bind(item,item).all();
  return json({ rows:rows.results });
}

async function deleteClaims(request,env,user) {
  requireAdmin(user,"claims");
  if (user.source==="preview" || !env.DB) return json({error:"READ_ONLY",message:"领用记录删除需要连接数据库"},403);
  const {entries,reason,returnStock=false}=await request.json();
  if (!Array.isArray(entries) || !entries.length || entries.length>100 ||
      entries.some(row=>!Number.isSafeInteger(row?.id)||row.id<1||!Number.isSafeInteger(row.revision)||row.revision<0) ||
      new Set(entries.map(row=>row.id)).size!==entries.length || typeof reason!=="string" || !reason.trim() ||
      reason.length>500 || typeof returnStock!=="boolean")
    return json({error:"INVALID_DELETE",message:"请选择领用记录并填写删除原因"},400);
  const result=await env.DB.prepare(`WITH matches AS MATERIALIZED (
      SELECT c.id FROM claims c JOIN json_each(?) j ON c.id=json_extract(j.value,'$.id')
      WHERE c.status='completed' AND c.supplement_key IS NULL AND c.revision=json_extract(j.value,'$.revision')
        AND (?=0 OR EXISTS(SELECT 1 FROM warehouses w WHERE w.id=c.warehouse_id AND w.active=1))
    ) UPDATE claims SET status='deleted',revision=revision+1,changed_by=?,change_reason=?,return_on_delete=?,updated_at=CURRENT_TIMESTAMP
      WHERE id IN (SELECT id FROM matches WHERE (SELECT COUNT(*) FROM matches)=?)`)
    .bind(JSON.stringify(entries),Number(returnStock),user.id,reason.trim(),Number(returnStock),entries.length).run();
  if (result.meta.changes!==entries.length) return json({error:"STALE_CLAIM",message:"所选记录有变动或缺少出库仓，请刷新后重新选择"},409);
  return json({ok:true,deleted:entries.length});
}

const claimRowsSQL=`SELECT cl.id,cl.claim_group,cl.pickup_qr_code,c.code AS category_code,cl.item_id,cl.user_name,cl.department_id,cl.department_name,cl.supplement_key,
  su.deduct_stock AS supplement_deducted,COALESCE(actor.name,su.actor_id) AS supplement_actor,su.reason AS supplement_reason,
  cl.warehouse_id,cl.warehouse_name,cl.warehouse_address,cl.warehouse_location,cl.quantity,cl.note,cl.revision,cl.change_reason,cl.status,cl.created_at,
  i.name AS item_name,i.unit,s.name AS subcategory_name,c.name AS category_name
  FROM claims cl JOIN items i ON i.id=cl.item_id JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
  LEFT JOIN claim_supplements su ON su.receipt_key=cl.supplement_key LEFT JOIN users actor ON actor.user_id=su.actor_id`;

const employeeClaimScope=`WITH own_claims AS (
  SELECT id,claim_group,created_at FROM claims WHERE user_id=? AND status<>'deleted'
  UNION ALL
  SELECT c.id,c.claim_group,c.created_at FROM legacy_claim_owners o
  JOIN claims c ON c.user_id='legacy:dingtalk-snapshot' AND c.request_key=o.source_key AND c.status<>'deleted'
  WHERE o.user_id=?
)`;

function employeeClaimMatchScope(terms) {
  return employeeClaimScope+`, matched_claims AS (
    SELECT own.* FROM own_claims own JOIN claims cl ON cl.id=own.id JOIN items i ON i.id=cl.item_id
    WHERE ${searchSQL(terms,"i.name","i.sku","cl.warehouse_name","cl.warehouse_address","cl.warehouse_location")}
  )`;
}

function employeeClaimRowsSQL(scope,byId) {
  const selection=byId?"SELECT claim_group FROM own_claims WHERE id=?":
    "SELECT claim_group FROM matched_claims GROUP BY claim_group ORDER BY MAX(created_at) DESC,MAX(id) DESC LIMIT ? OFFSET ?";
  return scope+" "+claimRowsSQL+` JOIN own_claims own ON own.id=cl.id
    WHERE cl.claim_group IN (${selection})
    ORDER BY cl.created_at DESC,cl.id DESC`;
}

async function legacyClaimOwners(request,env,user,url) {
  requireAdmin(user,"claims");
  if (!env.DB || user.source!=="dingtalk") return json({error:"READ_ONLY"},403);
  const db=env.DB;
  if (request.method==="GET") {
    const q=(url.searchParams.get("q")||"").trim().slice(0,100);
    const terms=searchTerms(q);
    if (!terms.length) return json({rows:[],members:[]});
    const memberTerms=searchTerms(url.searchParams.get("member")||q);
    const departmentSQL="(SELECT GROUP_CONCAT(d.name,' / ') FROM directory_memberships e JOIN directory_departments d ON d.id=e.department_id WHERE e.user_id=m.user_id)";
    const [history,members]=await Promise.all([
      db.prepare(`SELECT c.id,c.user_name,c.department_name,c.created_at,i.name AS item_name,c.quantity,
        o.user_id AS owner_id,m.name AS owner_name
        FROM claims c JOIN items i ON i.id=c.item_id LEFT JOIN legacy_claim_owners o ON o.source_key=c.request_key
        LEFT JOIN directory_members m ON m.user_id=o.user_id
        WHERE c.user_id='legacy:dingtalk-snapshot' AND c.status<>'deleted'
          AND (${searchSQL(terms,"c.user_name","c.department_name","c.id","'#' || c.id","i.name","i.sku")})
        ORDER BY c.id DESC LIMIT 50`).bind(...terms).all(),
      db.prepare(`SELECT m.user_id,m.name,
        ${departmentSQL} AS departments FROM directory_members m
        WHERE ${searchSQL(memberTerms,"m.name","m.user_id",departmentSQL)} ORDER BY m.name LIMIT 25`)
        .bind(...memberTerms).all(),
    ]);
    return json({rows:history.results,members:members.results});
  }
  const {ids,userId}=await request.json();
  if (!Array.isArray(ids) || !ids.length || ids.length>50 || new Set(ids).size!==ids.length ||
      ids.some(id=>!Number.isSafeInteger(id)||id<1) || (userId!==null && (typeof userId!=="string"||!userId)))
    return json({error:"INVALID_MAPPING",message:"请选择历史记录和钉钉成员"},400);
  if (userId && !(await db.prepare("SELECT 1 FROM directory_members WHERE user_id=?").bind(userId).first()))
    return json({error:"INVALID_MAPPING",message:"所选成员已不在已同步的通讯录"},409);
  const keys=JSON.stringify(ids);
  const select=`SELECT request_key FROM claims WHERE user_id='legacy:dingtalk-snapshot' AND status<>'deleted'
    AND id IN (SELECT value FROM json_each(?)) AND request_key IS NOT NULL`;
  const change=userId ? db.prepare(`INSERT INTO legacy_claim_owners(source_key,user_id,mapped_by)
    SELECT source.request_key,?,? FROM (${select}) source WHERE 1
    ON CONFLICT(source_key) DO UPDATE SET user_id=excluded.user_id,mapped_by=excluded.mapped_by,mapped_at=CURRENT_TIMESTAMP`).bind(userId,user.id,keys)
    : db.prepare(`DELETE FROM legacy_claim_owners WHERE source_key IN (${select})`).bind(keys);
  const writes=await db.batch([change,db.prepare(`INSERT INTO audit_logs(actor_id,actor_name,action,target_type,detail)
    VALUES (?,?,'map_legacy_claims','claim',json_object('ids',json(?),'userId',?))`).bind(user.id,user.name,keys,userId)]);
  return json({updated:writes[0].meta.changes});
}

async function reportClaims(url, env, user) {
  const query = url.searchParams;
  const from = query.get("from") || "";
  const to = query.get("to") || "";
  const department = query.get("department") || "";
  const departmentId = query.get("department_id") || "";
  const legacyDepartment = query.get("legacy_department") === "1";
  const queryText=String(query.get("q")||"").normalize("NFKC").trim();
  const groupedId=query.get("grouped")==="1" && /^#\d+$/.test(queryText) ? queryText.slice(1) : "";
  const claimId = Number(query.get("claim") || groupedId || 0);
  const terms = groupedId ? [] : searchTerms(queryText);
  const item = Number(query.get("item") || 0);
  const category = query.get("category") || "";
  const page = Math.max(1, Math.min(1000000, Number.parseInt(query.get("page"), 10) || 1));
  const all = query.get("all") === "1";
  const size = 25;
  if (user.source === "preview" || !env.DB) {
    const demo = env.LOCAL_REFERENCE || demoPayload(user);
    const source = demo.claims.filter((row) => (user.role === "admin" && query.get("scope")!=="mine") || row.user_name === user.name);
    const rows = source.filter((row) => {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(row.created_at) ? row.created_at : new Date(row.created_at.replace(" ", "T") + "Z")
        .toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
      return (!from || date >= from) && (!to || date <= to) &&
        (!claimId || row.id === claimId) && (!departmentId || row.department_id === departmentId) && (!legacyDepartment || !row.department_id) && (!departmentId && department ? row.department_name === department : true) &&
        (!item || row.item_id === item) && (!category || demo.inventory.find((entry) => entry.id === row.item_id)?.category_code === category) &&
        terms.every(term=>[row.user_name,row.item_name,row.department_name,row.warehouse_name,row.warehouse_address,
          demo.inventory.find(item=>item.id===row.item_id)?.sku,"#"+row.id].join(" ").normalize("NFKC").toLowerCase().includes(term));
    });
    return json({ rows: all ? rows : rows.slice((page - 1) * size, page * size), total: rows.length, size });
  }
  if (!canManage(user,"claims") || query.get("scope")==="mine") {
    const byId=query.has("claim") && query.get("claim")!=="";
    if (byId && (!Number.isSafeInteger(claimId)||claimId<1)) return json({error:"INVALID_CLAIM",message:"请输入领用单号"},400);
    const scope=byId?employeeClaimScope:employeeClaimMatchScope(terms);
    const args=[user.id,user.id,...(byId?[]:terms)];
    const result=await env.DB.prepare(employeeClaimRowsSQL(scope,byId)).bind(...args,...(byId?[claimId]:[size,(page-1)*size])).all();
    const total=byId ? Number(Boolean(result.results.length)) : (await env.DB.prepare(scope+
      " SELECT COUNT(DISTINCT claim_group) AS total FROM matched_claims").bind(...args).first()).total;
    return json({rows:result.results,total,size});
  }
  const joins = " FROM claims cl JOIN items i ON i.id=cl.item_id JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id";
  const conditions = ["cl.status<>'deleted'"];
  const args = [];
  if (from) { conditions.push("date(cl.created_at,'+8 hours') >= ?"); args.push(from); }
  if (to) { conditions.push("date(cl.created_at,'+8 hours') <= ?"); args.push(to); }
  if (claimId) { conditions.push("cl.id=?"); args.push(claimId); }
  if (departmentId) { conditions.push("cl.department_id=?"); args.push(departmentId); }
  if (legacyDepartment) conditions.push("cl.department_id IS NULL");
  if (!departmentId && department) { conditions.push("COALESCE(cl.department_name,'未分配部门') = ?"); args.push(department); }
  if (item) { conditions.push("cl.item_id = ?"); args.push(item); }
  if (category) { conditions.push("c.code = ?"); args.push(category); }
  if (terms.length) {
    conditions.push(searchSQL(terms,"cl.user_name","cl.department_name","i.name","i.sku","c.name","cl.warehouse_name","cl.warehouse_address","cl.id","'#' || cl.id"));
    args.push(...terms);
  }
  const scope = joins + (conditions.length ? " WHERE " + conditions.join(" AND ") : "");
  const select = claimRowsSQL+" WHERE "+conditions.join(" AND ");
  const order = " ORDER BY cl.created_at DESC,cl.id DESC";
  if (query.get("grouped")==="1") {
    const matching="SELECT DISTINCT cl.claim_group"+scope;
    const {total}=await env.DB.prepare("SELECT COUNT(*) AS total FROM ("+matching+")").bind(...args).first();
    const effectivePage=Math.min(page,Math.max(1,Math.ceil(total/size)));
    const selected=`WITH matches AS (${matching}), orders AS (
      SELECT c.claim_group,MAX(c.created_at) AS latest_time,MAX(c.id) AS latest_id
      FROM claims c JOIN matches m ON m.claim_group=c.claim_group
      WHERE c.status<>'deleted' GROUP BY c.claim_group ORDER BY latest_time DESC,latest_id DESC
      ${all?"":"LIMIT ? OFFSET ?"})
      ${claimRowsSQL} JOIN orders o ON o.claim_group=cl.claim_group WHERE cl.status<>'deleted'
      ORDER BY o.latest_time DESC,o.latest_id DESC,cl.id`;
    const result=await env.DB.prepare(selected).bind(...args,...(all?[]:[size,(effectivePage-1)*size])).all();
    return json({rows:result.results,total,size,page:effectivePage});
  }
  if (query.get("summary")==="1") {
    const dimensions=`WITH selected AS (
      SELECT cl.claim_group,cl.department_id,COALESCE(cl.department_name,'未分配部门') AS department_name,
        cl.item_id,i.name AS item_name,i.unit,cl.quantity ${scope}
    )`;
    const [summary,departments,items,units,sample]=await Promise.all([
      env.DB.prepare(dimensions+" SELECT COUNT(*) AS lines,COUNT(DISTINCT claim_group) AS orders FROM selected").bind(...args).first(),
      env.DB.prepare(dimensions+` SELECT department_id AS id,MAX(department_name) AS name,COUNT(DISTINCT claim_group) AS count,SUM(quantity) AS quantity
        FROM selected GROUP BY department_id,CASE WHEN department_id IS NULL THEN department_name END ORDER BY count DESC`).bind(...args).all(),
      env.DB.prepare(dimensions+` SELECT item_id AS id,MAX(item_name) AS name,MAX(unit) AS unit,COUNT(DISTINCT claim_group) AS count,SUM(quantity) AS quantity
        FROM selected GROUP BY item_id ORDER BY count DESC`).bind(...args).all(),
      env.DB.prepare(dimensions+" SELECT unit,SUM(quantity) AS quantity FROM selected GROUP BY unit ORDER BY unit").bind(...args).all(),
      env.DB.prepare(select+order+" LIMIT 10").bind(...args).all(),
    ]);
    return json({summary,departments:departments.results,items:items.results,units:units.results,rows:sample.results});
  }
  if (all) {
    const result = await env.DB.prepare(select + order).bind(...args).all();
    return json({ rows: result.results, total: result.results.length, size });
  }
  const [result, count] = await Promise.all([
    env.DB.prepare(select + order + " LIMIT ? OFFSET ?").bind(...args, size, (page - 1) * size).all(),
    env.DB.prepare("SELECT COUNT(*) AS total" + scope).bind(...args).first(),
  ]);
  return json({ rows: result.results, total: count.total, size });
}

const chinaDay=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
const validShortText=(value,max)=>typeof value==="string" && value.length<=max;
function validBusinessDay(day) {
  return typeof day==="string" && /^\d{4}-\d{2}-\d{2}$/.test(day) && day>="2000-01-01" && day<=chinaDay() &&
    !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day;
}

async function stockAccounting(request,env,user,url) {
  requireAdmin(user,"inventory");
  if (!env.DB || user.source!=="dingtalk") return json({error:"READ_ONLY"},403);
  const month=url.searchParams.get("month");
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month||"") || month>chinaDay().slice(0,7)) return json({error:"INVALID_MONTH",message:"请选择有效账期"},400);
  const db=env.DB;
  let closed=await db.prepare("SELECT snapshot,closed_by,closed_at FROM stock_month_closures WHERE month=?").bind(month).first();
  const change=request.method==="POST" ? await request.json() : null;
  if (change) {
    if (!user.owner && !canManage(user,"settings")) throw new AdminRequired("结账需要管理员设置权限");
    if (!validShortText(change.reason,500)||!change.reason.trim()||!["close","reopen"].includes(change.action))
      return json({error:"INVALID_CLOSE",message:"请填写结账或反结账原因"},400);
    if (change.action==="reopen") {
      if (!closed) return json({error:"NOT_CLOSED",message:"该月未结账"},409);
      await db.batch([
        db.prepare("DELETE FROM stock_month_closures WHERE month=?").bind(month),
        db.prepare(`INSERT INTO audit_logs(actor_id,actor_name,action,target_type,target_id,detail)
          VALUES (?,?,'stock_reopen','stock_month',?,?)`).bind(user.id,user.name,month,JSON.stringify({reason:change.reason,closedAt:closed.closed_at}))
      ]);
      closed=null;
    } else if (closed || month>=chinaDay().slice(0,7)) return json({error:"CLOSE_UNAVAILABLE",message:"只能结账已经结束且未结账的月份"},409);
  }
  if (closed) return json({...JSON.parse(closed.snapshot),closedAt:closed.closed_at,closedBy:closed.closed_by});
  const start=month+"-01";
  const dbMonth=await db.prepare("SELECT date(?,'+1 month') AS end").bind(start).first();
  const end=dbMonth.end;
  const [balances,events,receipts,claims]=await Promise.all([
    db.prepare(`SELECT w.warehouse_id,w.item_id,w.quantity,k.name AS warehouse,i.name,i.sku,i.unit,c.name AS category,s.name AS subcategory
      FROM warehouse_inventory w JOIN items i ON i.id=w.item_id JOIN warehouses k ON k.id=w.warehouse_id
      JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id`).all(),
    db.prepare(`SELECT e.*,i.name,i.sku,i.unit,c.name AS category,s.name AS subcategory,k.name AS warehouse,
      COALESCE(u.name,e.actor_id) AS actor FROM stock_accounting_events e
      JOIN items i ON i.id=e.item_id JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
      LEFT JOIN warehouses k ON k.id=e.warehouse_id LEFT JOIN users u ON u.user_id=e.actor_id
      WHERE e.posting_date>=? ORDER BY e.posting_date,e.source_id`).bind(start).all(),
    db.prepare(`SELECT 'RK-'||COALESCE((SELECT min(g.id) FROM replenishments g WHERE g.manual_receipt_key=r.manual_receipt_key),r.id) AS document,
      COALESCE(d.business_date,date(r.updated_at,'+8 hours')) AS business_date,r.updated_at AS posted_at,
      r.warehouse_id,r.warehouse_name AS warehouse,COALESCE(d.kind,CASE WHEN r.warehouse_id IS NULL THEN '历史导入' ELSE '补货入库' END) AS kind,
      COALESCE(r.receipt_snapshot->>'name',i.name) AS name,COALESCE(r.receipt_snapshot->>'unit',i.unit) AS unit,
      r.quantity,r.unit_price_cents,d.supplier,r.completed_by_name AS actor,COALESCE(r.receipt_note,d.note) AS note,
      x.created_at AS reversed_at,x.reason AS reversal_reason
      FROM replenishments r JOIN items i ON i.id=r.item_id LEFT JOIN intake_documents d ON d.receipt_key=r.manual_receipt_key
      LEFT JOIN intake_reversals x ON x.replenishment_id=r.id WHERE r.status='completed' AND business_date>=? AND business_date<?`).bind(start,end).all(),
    db.prepare(`SELECT cl.id,cl.claim_group,cl.warehouse_id,cl.warehouse_name AS warehouse,cl.user_name AS employee,cl.department_name AS department,
      i.name,i.unit,cl.quantity,cl.created_at AS business_at,cl.status,s.deduct_stock,cl.note
      FROM claims cl JOIN items i ON i.id=cl.item_id LEFT JOIN claim_supplements s ON s.receipt_key=cl.supplement_key
      WHERE date(cl.created_at,'+8 hours')>=? AND date(cl.created_at,'+8 hours')<?`).bind(start,end).all()
  ]);
  const byKey=new Map();
  const entry=row=>{
    const key=row.warehouse_id+":"+row.item_id;
    if (!byKey.has(key)) byKey.set(key,{...row,begin:0,receipt:0,receipt_reverse:0,transfer_in:0,transfer_out:0,claim:0,adjustment:0,opening:0,end:0});
    return byKey.get(key);
  };
  for (const row of balances.results) entry(row).end=row.quantity;
  const journal=[];
  for (const event of events.results) {
    if (event.posting_date>=end) {
      if (event.warehouse_id!=null) entry(event).end-=event.delta;
    } else {
      journal.push(event);
      if (event.warehouse_id!=null) entry(event)[event.kind]+=event.delta;
    }
  }
  const rows=[...byKey.values()].filter(row=>row.end || ["receipt","receipt_reverse","transfer_in","transfer_out","claim","adjustment","opening"].some(key=>row[key]));
  for (const row of rows) row.begin=row.end-row.receipt-row.receipt_reverse-row.transfer_in-row.transfer_out-row.claim-row.adjustment-row.opening;
  const data={month,rows,journal,receipts:receipts.results,claims:claims.results,closedAt:null};
  if (change?.action==="close") {
    await db.batch([
      db.prepare("INSERT INTO stock_month_closures(month,snapshot,closed_by) VALUES (?,?,?)").bind(month,JSON.stringify(data),user.id),
      db.prepare(`INSERT INTO audit_logs(actor_id,actor_name,action,target_type,target_id,detail)
        VALUES (?,?,'stock_close','stock_month',?,?)`).bind(user.id,user.name,month,JSON.stringify({reason:change.reason}))
    ]);
    return json({...data,closedAt:(await db.prepare("SELECT closed_at FROM stock_month_closures WHERE month=?").bind(month).first()).closed_at,closedBy:user.id});
  }
  return json(data);
}

async function receiptDetail(request,env,user,url) {
  requireAdmin(user,"inventory");
  if (!env.DB || user.source!=="dingtalk") return json({error:"READ_ONLY"},403);
  const id=Number(url.searchParams.get("id"));
  const db=env.DB;
  const row=await db.prepare(`SELECT r.*,d.business_date,d.attachment_name,d.attachment_base64,x.created_at AS reversed_at
    FROM replenishments r LEFT JOIN intake_documents d ON d.receipt_key=r.manual_receipt_key
    LEFT JOIN intake_reversals x ON x.replenishment_id=r.id WHERE r.id=? AND r.status='completed'`).bind(id).first();
  if (!row) return json({error:"NOT_FOUND"},404);
  if (request.method==="GET") {
    if (!row.attachment_base64) return json({error:"NOT_FOUND"},404);
    return json({name:row.attachment_name,data:row.attachment_base64});
  }
  const {price,reason}=await request.json();
  if (!Number.isSafeInteger(price)||price<0||price>1000000000||!validShortText(reason,500)||!reason.trim())
    return json({error:"INVALID_PRICE",message:"请填写有效单价和变更原因"},400);
  const result=await db.batch([
    db.prepare(`INSERT INTO audit_logs(actor_id,actor_name,action,target_type,target_id,detail)
      SELECT ?,?,'update_receipt_price','replenishment',CAST(r.id AS TEXT),
        json_object('before',r.unit_price_cents,'after',?,'reason',?)
      FROM replenishments r LEFT JOIN intake_documents d ON d.receipt_key=r.manual_receipt_key
      WHERE r.id=? AND r.status='completed' AND r.warehouse_id IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM intake_reversals x WHERE x.replenishment_id=r.id)
      AND NOT EXISTS(SELECT 1 FROM stock_month_closures m WHERE m.month=substr(COALESCE(d.business_date,date(r.updated_at,'+8 hours')),1,7))`)
      .bind(user.id,user.name,price,reason.trim(),id),
    db.prepare("UPDATE replenishments SET unit_price_cents=? WHERE id=? AND changes()=1").bind(price,id)
  ]);
  return result[1].meta.changes?json({ok:true}):json({error:"PRICE_LOCKED",message:"该单已结账、已冲销或仓库待确认"},409);
}

async function claimSupplement(request,env,user,url) {
  requireAdmin(user,"claim_supplement");
  if (!env.DB || user.source!=="dingtalk") return json({error:"READ_ONLY"},403);
  const db=env.DB;
  if (request.method==="GET") {
    const terms=searchTerms(url.searchParams.get("q"));
    if (!terms.length) return json({rows:[]});
    const rows=await db.prepare(`SELECT m.user_id AS id,m.name AS name,COALESCE(u.department_name,d.name) AS department
      FROM directory_members m LEFT JOIN users u ON u.user_id=m.user_id
      LEFT JOIN directory_memberships dm ON dm.user_id=m.user_id
      LEFT JOIN directory_departments d ON d.id=dm.department_id
      WHERE ${searchSQL(terms,"m.name","m.user_id","u.department_name","d.name")}
      GROUP BY m.user_id ORDER BY m.name,m.user_id LIMIT 25`).bind(...terms).all();
    return json({rows:rows.results});
  }
  const {action,key,person,warehouseId,businessAt,reason,note="",lines,mode,acceptDuplicate=false}=await request.json();
  if (action==="reverse") {
    if (!validShortText(key,240)||!validShortText(reason,500)||!reason.trim()) return json({error:"INVALID_REVERSAL"},400);
    const result=await db.batch([
      db.prepare(`UPDATE claims SET status='deleted',revision=revision+1,changed_by=?,change_reason=?,updated_at=CURRENT_TIMESTAMP,
        return_on_delete=(SELECT deduct_stock FROM claim_supplements WHERE receipt_key=?)
        WHERE supplement_key=? AND status='completed' AND EXISTS(SELECT 1 FROM claim_supplements s WHERE s.receipt_key=?
          AND (s.actor_id=? OR ?=1) AND NOT EXISTS(SELECT 1 FROM stock_month_closures m WHERE m.month=substr(s.business_at,1,7)))`)
        .bind(user.id,reason.trim(),key,key,key,user.id,Number(Boolean(user.owner))),
      db.prepare("UPDATE claim_supplements SET reversed_at=CURRENT_TIMESTAMP WHERE receipt_key=? AND changes()>0").bind(key)
    ]);
    return result[0].meta.changes?json({ok:true}):json({error:"SUPPLEMENT_LOCKED",message:"该补录已撤销、已结账或不属于当前经办人"},409);
  }
  if (!/^[\da-f-]{36}$/i.test(key||"") || !validShortText(person,128) || !Number.isSafeInteger(warehouseId) ||
      !validShortText(businessAt,16) || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(businessAt) ||
      !validBusinessDay(businessAt.slice(0,10)) || Date.parse(businessAt+":00+08:00")>Date.now() ||
      !validShortText(reason,500)||!reason.trim()||!validShortText(note,500)||!validDesktopLines(lines) ||
      (mode!=null && !["deduct","record"].includes(mode))) return json({error:"INVALID_SUPPLEMENT",message:"请检查领用人、实际时间、仓库和数量"},400);
  const group=user.id+":"+key;
  const ordered=lines.map(({itemId,quantity})=>({itemId,quantity})).sort((a,b)=>a.itemId-b.itemId);
  const payload=JSON.stringify({person,warehouseId,businessAt,reason,note,lines:ordered,mode});
  const existing=async()=>db.prepare(`SELECT min(c.id) AS id,s.submission FROM claim_supplements s
    JOIN claims c ON c.supplement_key=s.receipt_key WHERE s.receipt_key=?`).bind(group).first();
  const previous=await existing();
  if (previous.id) return previous.submission===payload?json({id:previous.id,key:group}):json({error:"REQUEST_CONFLICT",message:"补录内容已变化"},409);
  const recordedAt=new Date(businessAt+":00+08:00").toISOString().slice(0,19).replace("T"," ");
  const itemIds=JSON.stringify(ordered.map(row=>row.itemId));
  const picker=await db.prepare(`SELECT m.user_id,m.name,COALESCE(NULLIF(NULLIF(u.department_name,''),'未分配部门'),d.name) AS department_name,
      COALESCE(NULLIF(u.department_id,''),d.id) AS department_id
    FROM directory_members m LEFT JOIN users u ON u.user_id=m.user_id
    LEFT JOIN directory_memberships dm ON dm.user_id=m.user_id LEFT JOIN directory_departments d ON d.id=dm.department_id
    WHERE m.user_id=? ORDER BY d.depth DESC,d.id LIMIT 1`).bind(person).first();
  const warehouse=await claimWarehouse(env,warehouseId);
  if (!picker?.department_id||!picker.department_name||!warehouse)
    return json({error:"INVALID_SUPPLEMENT",message:"请核对员工部门和仓库"},409);
  const {eligible}=await db.prepare(`SELECT count(*) AS eligible FROM items i
    JOIN subcategories s ON s.id=i.subcategory_id AND s.active=1
    JOIN categories c ON c.id=s.category_id AND c.active=1 AND c.employee_visible=1
    WHERE i.active=1 AND i.id IN (SELECT value FROM json_each(?))
    AND EXISTS (SELECT 1 FROM item_claim_recipients r WHERE r.item_id=i.id AND (r.user_id IS NULL OR r.user_id=?))`)
    .bind(itemIds,person).first();
  if (eligible!==ordered.length) return json({error:"SUPPLEMENT_ITEM",message:"有物品已停用或该员工不可领用，请核对物品"},409);
  const {results:pending}=await db.prepare(`SELECT r.id FROM desktop_claim_requests r,json_each(r.lines) j
    WHERE r.status='pending' AND r.warehouse_id=? AND r.user_id=? AND j.value->>'itemId' IN (SELECT value FROM json_each(?))
    GROUP BY r.id LIMIT 10`).bind(warehouseId,person,itemIds).all();
  if (pending.length) return json({error:"PENDING_DUPLICATE",requestIds:pending.map(row=>row.id),message:"已有待确认申领，请先处理原申请"},409);
  if (!acceptDuplicate && await db.prepare(`SELECT 1 FROM claims WHERE user_id=? AND warehouse_id=? AND status='completed'
    AND date(created_at,'+8 hours')=? AND item_id IN (SELECT value FROM json_each(?)) LIMIT 1`)
    .bind(person,warehouseId,businessAt.slice(0,10),itemIds).first())
    return json({error:"POSSIBLE_DUPLICATE",message:"该员工当天在此仓有相同物品的领用记录，请核对是否重复"},409);
  const {results:counted}=await db.prepare(`SELECT DISTINCT item_id FROM warehouse_stock_adjustments WHERE warehouse_id=?
    AND created_at>? AND item_id IN (SELECT value FROM json_each(?)) AND reason NOT LIKE '入库冲销 RK-%'`).bind(warehouseId,recordedAt,itemIds).all();
  if (counted.length && !mode) return json({error:"COUNT_AFTER_CLAIM",message:"领用时间之后有库存调整。请按物品核对是否已经扣减",itemIds:counted.map(row=>row.item_id)},409);
  if (mode==="record" && (counted.length!==ordered.length || reason.trim().length<3))
    return json({error:"RECORD_ONLY_INVALID",message:"仅登记适用于已有库存调整的物品，请分开补录并填写具体原因"},409);
  const insert=db.prepare(`INSERT INTO claim_supplements(receipt_key,actor_id,business_at,reason,deduct_stock,submission)
    VALUES (?,?,?,?,?,?)`).bind(group,user.id,businessAt,reason.trim(),Number(mode!=="record"),payload);
  const linkPerson=db.prepare(`INSERT INTO users(user_id,name,role,department_id,department_name)
    VALUES (?,?,'employee',?,?) ON CONFLICT(user_id) DO NOTHING`)
    .bind(person,picker.name,picker.department_id,picker.department_name);
  const claims=db.prepare(`INSERT INTO claims(user_id,user_name,department_id,department_name,item_id,quantity,note,request_key,
    warehouse_id,warehouse_name,warehouse_address,created_at,supplement_key)
    SELECT ?,?,?,?,j.value->>'itemId',j.value->>'quantity',?,'custom:'||?||':'||j.key,?,?,?, ?,?
    FROM json_each(?) j`).bind(person,picker.name,picker.department_id,picker.department_name,note.trim()||reason.trim(),
      "manual-"+group.replaceAll(":","-"),warehouseId,warehouse.name,warehouse.address,recordedAt,group,JSON.stringify(ordered));
  try {
    await db.batch([linkPerson,insert,claims]);
  } catch(error) {
    const saved=await existing();
    if (saved.id && saved.submission===payload) return json({id:saved.id,key:group});
    if (/INSUFFICIENT_STOCK|ITEM_CLAIM_DENIED|WAREHOUSE_STOCK/.test(String(error.message)))
      return json({error:"SUPPLEMENT_STOCK",message:"库存或物品领用权限有变，整单未补录"},409);
    throw error;
  }
  return json({id:(await existing()).id,key:group});
}

async function manualIntake(request,env,user) {
  requireAdmin(user,"inventory");
  if (!env.DB || user.source!=="dingtalk") return json({error:"READ_ONLY",message:"请登录后登记入库"},403);
  const {key,warehouseId,lines,businessDate=chinaDay(),kind="采购入库",supplier="",note="",attachment=null,acceptDuplicate=false}=await request.json();
  if (!/^[\da-f-]{36}$/i.test(key||"") || !Number.isSafeInteger(warehouseId) || !Array.isArray(lines) || !lines.length || lines.length>200 ||
      lines.some(row=>!row || (row.newItem ? (!validShortText(row.newItem.name,120)||!row.newItem.name.trim()||
        !validShortText(row.newItem.unit,12)||!row.newItem.unit.trim()||!Number.isSafeInteger(row.newItem.subcategoryId)) :
        !Number.isSafeInteger(row.itemId)||row.itemId<1) || !Number.isSafeInteger(row.quantity) || row.quantity<1 || row.quantity>1000000 ||
        (row.price!=null && (!Number.isSafeInteger(row.price)||row.price<0||row.price>1000000000)) || !validShortText(row.note??"",500)) ||
      !validBusinessDay(businessDate) || !["采购入库","其他入库"].includes(kind) || !validShortText(supplier,120) || !validShortText(note,500) ||
      (attachment && (!validShortText(attachment.name,160)||!attachment.name||typeof attachment.data!=="string"||
        attachment.data.length>1400000||!/^[A-Za-z0-9+/]+={0,2}$/.test(attachment.data)||attachment.data.length%4!==0)) ||
      new Set(lines.map(row=>row.newItem?JSON.stringify([row.newItem.subcategoryId,row.newItem.name.normalize("NFKC").trim().toLowerCase()]):row.itemId)).size!==lines.length)
    return json({error:"INVALID_RECEIPT",message:"请选择仓库、不同物品和有效入库数量"},400);
  const db=env.DB;
  const group=user.id+":"+key;
  const payload=JSON.stringify({warehouseId,businessDate,kind,supplier,note,lines:lines.map(({itemId,newItem,quantity,price,note})=>
    ({itemId,newItem,quantity,price:price??null,note:note??""})).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))});
  const existing=()=>db.prepare(`SELECT count(r.id) AS count,min(r.id) AS id,max(d.submission) AS submission
    FROM replenishments r LEFT JOIN intake_documents d ON d.receipt_key=r.manual_receipt_key
    WHERE r.manual_receipt_key=? AND r.status='completed'`).bind(group).first();
  const receiptResult=prior=>prior.submission && prior.submission!==payload
    ? json({error:"REQUEST_CONFLICT",message:"入库内容已变化，请重新提交"},409)
    : json({id:prior.id,count:prior.count});
  const prior=await existing();
  if (prior.id) return receiptResult(prior);
  if (!acceptDuplicate && await db.prepare(`SELECT 1 FROM intake_documents d JOIN replenishments r ON r.manual_receipt_key=d.receipt_key
    WHERE d.submission=? AND NOT EXISTS(SELECT 1 FROM intake_reversals x WHERE x.replenishment_id=r.id) LIMIT 1`).bind(payload).first())
    return json({error:"DUPLICATE_RECEIPT",message:"已有相同仓库、日期和明细的入库单，请核对是否重复入库"},409);
  if (!await claimWarehouse(env,warehouseId)) return json({error:"INVALID_WAREHOUSE",message:"仓库不存在或已停用"},409);
  const insert=`INSERT INTO replenishments(item_id,suggested_quantity,quantity,status,created_by,target_warehouse_id,manual_receipt_key,unit_price_cents,receipt_note)
    VALUES (ITEM_REFERENCE,?,?,'draft',?,?,?,?,?)`;
  const receiptLines=lines.flatMap(row=>{
    const values=[row.quantity,row.quantity,user.id,warehouseId,group,row.price??null,row.note??null];
    if (!row.newItem) return [db.prepare(insert.replace("ITEM_REFERENCE","?")).bind(row.itemId,...values)];
    const {name,unit,subcategoryId}=row.newItem;
    const sku="LW-"+crypto.randomUUID().replaceAll("-","").slice(0,16).toUpperCase();
    const create=db.prepare(`INSERT INTO items(subcategory_id,name,sku,unit,stock,safety_stock,warehouse_id,storage_warehouse_id,movement_actor)
      SELECT s.id,?,?,?,0,0,?,?,? FROM subcategories s JOIN categories c ON c.id=s.category_id
      WHERE s.id=? AND s.active=1 AND c.active=1 AND s.warehouse_id=(
        CASE WHEN EXISTS(SELECT 1 FROM categories WHERE warehouse_id=? AND active=1) THEN ? ELSE 1 END)
      AND NOT EXISTS(SELECT 1 FROM items i WHERE i.subcategory_id=s.id AND i.warehouse_id=? AND i.name=? COLLATE NOCASE)`)
      .bind(name.trim(),sku,unit.trim(),warehouseId,warehouseId,user.id,subcategoryId,warehouseId,warehouseId,warehouseId,name.trim());
    return [create,db.prepare(insert.replace("ITEM_REFERENCE","(SELECT id FROM items WHERE sku=?)")).bind(sku,...values)];
  });
  const doc=db.prepare(`INSERT INTO intake_documents(receipt_key,business_date,kind,supplier,note,submission,attachment_name,attachment_base64)
    VALUES (?,?,?,?,?,?,?,?)`).bind(group,businessDate,kind,supplier,note,payload,attachment?.name??null,attachment?.data??null);
  const update=db.prepare(`UPDATE replenishments SET status='completed',completed_by=?,completed_by_name=?,warehouse_id=target_warehouse_id,
    warehouse_name=(SELECT name FROM warehouses WHERE id=target_warehouse_id),
    warehouse_address=(SELECT address FROM warehouses WHERE id=target_warehouse_id),updated_at=CURRENT_TIMESTAMP
    WHERE manual_receipt_key=? AND status='draft'`).bind(user.id,user.name,group);
  try {
    await db.batch([doc,...receiptLines,update]);
  } catch(error) {
    const previous=await existing();
    if (previous.id) return receiptResult(previous);
    if (/constraint|FOREIGN KEY|ARCHIVED|INACTIVE/.test(String(error.message)))
      return json({error:"INVALID_RECEIPT",message:"仓库或物品已变化，本单未入库"},409);
    throw error;
  }
  return receiptResult(await existing());
}

async function reverseIntake(request,env,user) {
  requireAdmin(user,"inventory");
  if (!env.DB || user.source!=="dingtalk") return json({error:"READ_ONLY",message:"请登录后操作"},403);
  const {id,reason:rawReason}=await request.json();
  const reason=typeof rawReason==="string"?rawReason.trim():"";
  if (!Number.isSafeInteger(id) || id<1 || !reason || reason.length>500)
    return json({error:"INVALID_REVERSAL",message:"请填写冲销原因"},400);
  try {
    const result=await env.DB.prepare(`INSERT INTO intake_reversals(replenishment_id,actor_id,reason)
      SELECT r.id,?,? FROM replenishments r JOIN replenishments anchor ON anchor.id=?
      WHERE r.status='completed' AND r.warehouse_id IS NOT NULL
        AND (r.id=anchor.id OR r.manual_receipt_key=anchor.manual_receipt_key)
        AND NOT EXISTS(SELECT 1 FROM intake_reversals x WHERE x.replenishment_id=r.id)`).bind(user.id,reason,id).run();
    return result.meta.changes?json({ok:true,count:result.meta.changes}):json({error:"NO_RECEIPT",message:"该入库单已冲销或没有可冲销的入库记录"},409);
  } catch(error) {
    if (/RECEIPT_STOCK|WAREHOUSE_STOCK/.test(String(error.message)))
      return json({error:"RECEIPT_STOCK",message:"可用库存不足或仓库已停用，整单未冲销"},409);
    throw error;
  }
}

async function replenishmentHistory(url, env, user) {
  requireAdmin(user,"inventory");
  if (user.source === "preview" || !env.DB) return json({ rows: [] });
  const item = Number(url.searchParams.get("item") || 0);
  if (url.searchParams.has("page")) {
    const query=url.searchParams;
    const warehouse=query.get("warehouse")||"";
    const conditions=[];
    const args=[];
    if (warehouse==="unknown") conditions.push("warehouse_id IS NULL");
    else if (/^[1-9]\d*$/.test(warehouse)) { conditions.push("warehouse_id=?"); args.push(Number(warehouse)); }
    if (/^(RK|DB)-\d+$/.test(query.get("document")||"")) { conditions.push("document=?"); args.push(query.get("document")); }
    if (query.get("kind")) { conditions.push("kind=?"); args.push(query.get("kind")); }
    if (query.get("amount")==="missing") conditions.push("reversible=1 AND unit_price_cents IS NULL");
    if (query.get("amount")==="entered") conditions.push("unit_price_cents IS NOT NULL");
    for (const [key,operator] of [["from",">="],["to","<="]]) {
      const date=query.get(key);
      if (/^\d{4}-\d{2}-\d{2}$/.test(date||"")) {
        conditions.push(`business_date${operator}?`);
        args.push(date);
      }
    }
    const terms=searchTerms(query.get("q"));
    conditions.push(searchSQL(terms,"item_name","sku","completed_by_name","document","supplier","note"));
    args.push(...terms);
    const receipts=`WITH receipts AS (
      SELECT r.id,'RK-'||COALESCE((SELECT min(g.id) FROM replenishments g WHERE g.manual_receipt_key=r.manual_receipt_key),r.id) AS document,
        COALESCE(doc.kind,CASE WHEN r.warehouse_id IS NULL THEN '历史导入' WHEN r.manual_receipt_key IS NOT NULL THEN '手动入库' ELSE '补货入库' END) AS kind,
        r.quantity,r.warehouse_id,r.warehouse_name,r.warehouse_address,r.updated_at,r.completed_by_name,
        COALESCE(r.receipt_snapshot->>'name',i.name) AS item_name,COALESCE(r.receipt_snapshot->>'unit',i.unit) AS unit,COALESCE(r.receipt_snapshot->>'sku',i.sku) AS sku,
        x.created_at AS reversed_at,x.reason AS reversal_reason,r.warehouse_id IS NOT NULL AS reversible,
        COALESCE(doc.business_date,date(r.updated_at,'+8 hours')) AS business_date,doc.supplier,doc.note,r.receipt_note,doc.attachment_name,
        r.unit_price_cents,r.receipt_snapshot->>'before' AS before_stock,r.receipt_snapshot->>'after' AS after_stock,
        r.receipt_snapshot->>'category' AS category,r.receipt_snapshot->>'subcategory' AS subcategory
        FROM replenishments r JOIN items i ON i.id=r.item_id LEFT JOIN intake_reversals x ON x.replenishment_id=r.id
        LEFT JOIN intake_documents doc ON doc.receipt_key=r.manual_receipt_key WHERE r.status='completed'
      UNION ALL
      SELECT t.id,'DB-'||t.id,'调拨入库',t.quantity,t.destination_id,w.name,w.address,t.created_at,u.name,i.name,i.unit,i.sku,NULL,NULL,0,
        date(t.created_at,'+8 hours'),NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL
        FROM warehouse_transfers t JOIN warehouses w ON w.id=t.destination_id
        JOIN items i ON i.id=t.item_id LEFT JOIN users u ON u.user_id=t.actor_id
      )`;
    const where=conditions.join(" AND ");
    const {total}=await env.DB.prepare(`${receipts} SELECT count(DISTINCT document) AS total FROM receipts WHERE ${where}`).bind(...args).first();
    const size=query.get("export")==="1"?5000:30;
    const pages=Math.max(1,Math.ceil(total/size));
    const page=Math.min(pages,Math.max(1,parseInt(query.get("page"),10)||1));
    const rows=await env.DB.prepare(`${receipts},
      matching AS (SELECT * FROM receipts WHERE ${where}),
      documents AS (SELECT document,max(updated_at) AS date FROM matching GROUP BY document
        ORDER BY date DESC,document DESC LIMIT ? OFFSET ?)
      SELECT m.* FROM receipts m JOIN documents d USING(document) ORDER BY d.date DESC,d.document DESC,m.id`).bind(...args,size,(page-1)*size).all();
    return json({rows:rows.results,total,pages,page});
  }
  const filter = item ? " AND r.item_id=?" : "";
  const rows = await env.DB.prepare("SELECT r.id,r.item_id,r.quantity,r.warehouse_id,r.storage_location,r.warehouse_name,r.warehouse_address,r.updated_at,r.completed_by_name,i.name AS item_name,i.unit FROM replenishments r JOIN items i ON i.id=r.item_id WHERE r.status='completed'" + filter + " ORDER BY r.updated_at DESC,r.id DESC LIMIT 50").bind(...(item ? [item] : [])).all();
  return json({ rows: rows.results });
}

async function generateReplenishments(request, env, user) {
  requireAdmin(user,"inventory");
  const {itemId=null,warehouseId=1}=await request.json().catch(()=>({}));
  if (itemId !== null && (!Number.isSafeInteger(itemId) || itemId < 1)) return json({error:"INVALID_ITEM",message:"请选择有效物品"},400);
  if (user.source === "preview" || !env.DB) return json({ ok: true, generated: 0 });
  await ensureSeedData(env.DB,env.PRODUCTION_LOCAL);
  if (!Number.isSafeInteger(warehouseId) || !(await claimWarehouse(env,warehouseId)))
    return json({error:"INVALID_WAREHOUSE",message:"请选择要补货的仓库"},400);
  const result=await env.DB.prepare(`INSERT INTO replenishments(item_id,suggested_quantity,quantity,status,created_by,target_warehouse_id)
    SELECT i.id,MAX(1,i.safety_stock-w.available),MAX(1,i.safety_stock-w.available),'draft',?,w.warehouse_id
    FROM available_warehouse_inventory w JOIN items i ON i.id=w.item_id
    JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
    WHERE w.warehouse_id=? AND (? IS NULL OR i.id=?) AND i.active=1 AND s.active=1 AND c.active=1
      AND (w.warehouse_id=1 OR EXISTS(SELECT 1 FROM warehouse_stock b WHERE b.warehouse_id=w.warehouse_id AND b.item_id=i.id))
      AND (w.quantity=0 OR (w.available>0 AND w.available<i.safety_stock))
      AND NOT EXISTS(SELECT 1 FROM replenishments r WHERE r.item_id=i.id
        AND COALESCE(r.target_warehouse_id,1)=w.warehouse_id AND r.status IN ('draft','ordered'))`)
    .bind(user.id,warehouseId,itemId,itemId).run();
  return json({ ok: true, generated: result.meta.changes });
}

async function updateReplenishment(request, env, user, id) {
  requireAdmin(user,"inventory");
  const { quantity } = await request.json();
  if (!Number.isSafeInteger(quantity) || quantity < 1) return json({ error: "INVALID_QUANTITY", message: "请输入正整数" }, 400);
  if (user.source === "preview" || !env.DB) return json({ ok: true, id, quantity });
  const result = await env.DB.prepare("UPDATE replenishments SET quantity=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status IN ('draft','ordered')").bind(quantity, id).run();
  if (!result.meta.changes) return json({ error: "NOT_PENDING", message: "补货单已变更，请刷新后重试" }, 409);
  return json({ ok: true, id, quantity });
}

async function cancelReplenishment(env,user,id) {
  requireAdmin(user,"inventory");
  if (!env.DB || user.source==="preview") return json({error:"READ_ONLY"},403);
  const result=await env.DB.prepare(`UPDATE replenishments SET status='cancelled',updated_at=CURRENT_TIMESTAMP
    WHERE id=? AND status IN ('draft','ordered')`).bind(id).run();
  return result.meta.changes ? json({ok:true}) : json({error:"NOT_PENDING",message:"补货单已处理，请刷新"},409);
}

async function completeReplenishment(request, env, user, id) {
  requireAdmin(user,"inventory");
  const { quantity, warehouseId, locationId, storageLocation } = await request.json();
  return applyReplenishments(env, user, [{ id, quantity, warehouseId, locationId, storageLocation }]);
}

async function completeAllReplenishments(request, env, user) {
  requireAdmin(user,"inventory");
  const { rows } = await request.json();
  return applyReplenishments(env, user, rows);
}

async function applyReplenishments(env, user, rows) {
  if (!Array.isArray(rows) || !rows.length || rows.some((row) => !Number.isSafeInteger(row?.id) || row.id < 1 ||
      !Number.isSafeInteger(row.quantity) || row.quantity < 1 ||
      (row.warehouseId != null && (!Number.isSafeInteger(row.warehouseId) || row.warehouseId < 1)) ||
      (row.locationId != null && (!Number.isSafeInteger(row.locationId) || row.locationId < 1)) ||
      (row.storageLocation != null && (typeof row.storageLocation !== "string" || row.storageLocation.trim().length > 120))) ||
      new Set(rows.map((row) => row.id)).size !== rows.length) {
    return json({ error: "INVALID_REPLENISHMENTS", message: "请选择有效的待办补货单" }, 400);
  }
  if (user.source === "preview" || !env.DB) return json({ ok:true, completed:rows.length, rows:rows.map(({id}) => ({id,status:"completed"})) });
  const result = await env.DB.prepare(`
    WITH submitted AS (
      SELECT json_extract(value,'$.id') AS id, json_extract(value,'$.quantity') AS quantity,
        COALESCE(json_extract(value,'$.warehouseId'),1) AS warehouse_id,
        json_extract(value,'$.locationId') AS location_id,
        NULLIF(TRIM(json_extract(value,'$.storageLocation')),'') AS legacy_location
      FROM json_each(?)
    ), requested AS (
      SELECT s.id,s.quantity,w.id AS warehouse_id,w.name,w.address,
        CASE WHEN s.location_id IS NULL THEN s.legacy_location ELSE l.name END AS location
      FROM submitted s JOIN warehouses w ON w.id=s.warehouse_id AND w.active=1
      LEFT JOIN warehouse_locations l ON l.id=s.location_id AND l.warehouse_id=w.id
      WHERE s.location_id IS NULL OR l.id IS NOT NULL
    )
    UPDATE replenishments SET status='completed', completed_by=?, completed_by_name=?,
      (warehouse_id,warehouse_name,warehouse_address,storage_location)=(
        SELECT warehouse_id,name,address,CASE WHEN warehouse_id=1 THEN
          COALESCE(location,(SELECT storage_location FROM items WHERE id=replenishments.item_id)) END
        FROM requested WHERE id=replenishments.id
      ), updated_at=CURRENT_TIMESTAMP
    WHERE id IN (SELECT id FROM requested WHERE quantity=replenishments.quantity)
      AND status IN ('draft','ordered') AND EXISTS(
        SELECT 1 FROM items i JOIN subcategories s ON s.id=i.subcategory_id JOIN categories c ON c.id=s.category_id
        WHERE i.id=replenishments.item_id AND i.active=1 AND s.active=1 AND c.active=1
      ) RETURNING id
  `).bind(JSON.stringify(rows), user.id, user.name).all();
  const completed = new Set(result.results.map((row) => row.id));
  return json({ ok:true,completed:completed.size,rows:rows.map(({id}) => ({id,status:completed.has(id) ? 'completed' : 'conflict'})) });
}

const itemDeletionStock="SELECT wi.warehouse_id,wi.quantity FROM warehouse_inventory wi WHERE wi.item_id=items.id AND wi.quantity<>0";
const itemDeletionReplenishments="SELECT r.id,COALESCE(r.target_warehouse_id,1) AS warehouse_id FROM replenishments r WHERE r.item_id=items.id AND r.status IN ('draft','ordered')";
const itemDeletionRequests="SELECT r.id FROM desktop_claim_requests r WHERE r.status='pending' AND EXISTS (SELECT 1 FROM json_each(r.lines) j WHERE j.value->>'itemId'=items.id)";

async function itemDeletionBatch(request,env,user) {
  requireAdmin(user,"inventory");
  if (user.source==="preview" ? !(env.LOCAL_REFERENCE && env.LOCAL_METADATA) : !env.DB) {
    return json({error:"READ_ONLY",message:"请在正式管理后台删除物品"},503);
  }
  const {ids,commit}=await request.json() || {};
  if (!Array.isArray(ids) || !ids.length || ids.length>2000 || ids.some(id=>!Number.isSafeInteger(id)||id<1) || typeof commit!=="boolean") {
    return json({error:"INVALID_ITEM",message:"请选择 1 至 2000 项有效物品"},400);
  }
  return json(await processItemDeletion(env,user,[...new Set(ids)],commit));
}

async function processItemDeletion(env,user,ids,commit) {
  const deleted=[];
  let rows;
  if (user.source==="preview" && env.LOCAL_REFERENCE && env.LOCAL_METADATA) {
    rows=env.LOCAL_REFERENCE.inventory.filter(item=>ids.includes(item.id)).map(item=>{
      const active=item.item_active??item.active??1;
      const stock=Number(item.stock)?[{warehouse_id:item.warehouse_id||1,quantity:Number(item.stock)}]:[];
      if (commit && active && !stock.length) {
        item.active=0;
        item.item_active=0;
        deleted.push(item.id);
      }
      return {id:item.id,name:item.name,unit:item.unit,active,stock,replenishments:[],requests:[]};
    });
  } else {
    const db=env.DB;
    const selected="id IN (SELECT value FROM json_each(?))";
    const input=JSON.stringify(ids);
    if (commit) {
      const updated=await db.prepare(`UPDATE items SET active=0,updated_at=CURRENT_TIMESTAMP
        WHERE ${selected} AND active<>0
        AND NOT EXISTS(${itemDeletionStock})
        AND NOT EXISTS(${itemDeletionReplenishments})
        AND NOT EXISTS(${itemDeletionRequests}) RETURNING id`).bind(input).all();
      deleted.push(...updated.results.map(row=>row.id));
    }
    const result=await db.prepare(`SELECT id,name,unit,active,
      (SELECT json_group_array(json_object('warehouse_id',stock.warehouse_id,'quantity',stock.quantity)) FROM (${itemDeletionStock}) stock) AS stock,
      (SELECT json_group_array(json_object('id',docs.id,'warehouse_id',docs.warehouse_id)) FROM (${itemDeletionReplenishments}) docs) AS replenishments,
      (SELECT json_group_array(docs.id) FROM (${itemDeletionRequests}) docs) AS requests
      FROM items WHERE ${selected}`).bind(input).all();
    rows=result.results.map(row=>({...row,stock:JSON.parse(row.stock),replenishments:JSON.parse(row.replenishments),requests:JSON.parse(row.requests)}));
  }
  const byId=new Map(rows.map(row=>[row.id,row]));
  const removed=new Set(deleted);
  return {deleted,rows:ids.filter(id=>!removed.has(id)).map(id=>{
    const item=byId.get(id);
    if (!item) return {id,reason:"物品不存在"};
    const {active,...details}=item;
    const blocked=item.stock.length || item.replenishments.length || item.requests.length;
    return {...details,eligible:!commit && Boolean(active) && !blocked,
      reason:!active?"物品已停用":commit && !blocked?"物品状态已变化，请重新检查":""};
  })};
}

async function archiveItem(env,user,id) {
  requireAdmin(user,"inventory");
  if (!Number.isSafeInteger(id) || id<1) return json({error:"INVALID_ITEM",message:"请选择有效物品"},400);
  if (user.source==="preview" ? !(env.LOCAL_REFERENCE && env.LOCAL_METADATA) : !env.DB) {
    return json({error:"READ_ONLY",message:"请在正式管理后台删除物品"},503);
  }
  const {rows}=await processItemDeletion(env,user,[id],true);
  const row=rows[0];
  if (row && !row.name) return json({error:"NOT_FOUND",message:row.reason},404);
  if (row && row.reason!=="物品已停用") return json({error:"ITEM_IN_USE",message:"该物品仍有库存、待补货单或待确认申领，请处理后再停用",details:row},409);
  return json({ok:true,id});
}

function itemClaimAccess(body) {
  if (body.claimAccess===undefined) return {};
  const {claimAccess,claimUserIds=[]}=body;
  if (!["open","restricted","paused"].includes(claimAccess) || !Array.isArray(claimUserIds) ||
      claimUserIds.length>100 || claimUserIds.some(id=>typeof id!=="string" || !/^[^\s\x00-\x1F\x7F]{1,128}$/.test(id)) ||
      (claimAccess==="restricted" && !claimUserIds.length)) return null;
  return {mode:claimAccess,users:JSON.stringify(claimAccess==="restricted"?[...new Set(claimUserIds)]:[])};
}

async function updateItem(request, env, user, id) {
  requireAdmin(user,"inventory");
  const body = await request.json();
  if (Object.hasOwn(body,"storageLocation")) {
    if (typeof body.storageLocation !== "string" || body.storageLocation.trim().length > 120 || typeof body.expectedLocation !== "string") {
      return json({error:"INVALID_LOCATION",message:"请输入 120 字以内的库存位置"},400);
    }
    if (user.source === "preview" || !env.DB) return json({ok:true,id});
    const result = await env.DB.prepare("UPDATE items SET storage_location=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND COALESCE(storage_location,'')=?")
      .bind(body.storageLocation.trim() || null,id,body.expectedLocation).run();
    if (!result.meta.changes) return json({error:"STALE_LOCATION",message:"库存位置已变化，请刷新后重试"},409);
    return json({ok:true,id});
  }
  if (Object.hasOwn(body,"warehouseCount") || (Object.hasOwn(body,"lossQuantity") && body.warehouseId!=null)) {
    const {warehouseId,expectedWarehouseStock,reason}=body;
    const after=Object.hasOwn(body,"warehouseCount") ? body.warehouseCount : expectedWarehouseStock-body.lossQuantity;
    if (!Number.isSafeInteger(warehouseId)||warehouseId<1 || !Number.isSafeInteger(expectedWarehouseStock) ||
        !Number.isSafeInteger(after)||after<0 ||
        (Object.hasOwn(body,"lossQuantity") && (!Number.isSafeInteger(body.lossQuantity)||body.lossQuantity<1)) ||
        typeof reason!=="string" || !reason.trim() || reason.length>500)
      return json({error:"INVALID_ADJUSTMENT",message:"请选择仓库并填写有效的盘点数量及原因"},400);
    if (user.source==="preview" || !env.DB) return json({error:"READ_ONLY"},403);
    try {
      await env.DB.prepare(`INSERT INTO warehouse_stock_adjustments(warehouse_id,item_id,before_quantity,after_quantity,reason,actor_id)
        VALUES (?,?,?,?,?,?)`).bind(warehouseId,id,expectedWarehouseStock,after,reason.trim(),user.id).run();
    } catch (error) {
      if (/WAREHOUSE_STOCK|FOREIGN KEY/.test(String(error.message)))
        return json({error:"STALE_STOCK",message:"库存或预占已变化，请刷新仓库余额后再盘点"},409);
      throw error;
    }
    return json({ok:true,warehouseStock:after});
  }
  if (Object.hasOwn(body,"lossQuantity")) {
    const {lossQuantity,expectedStock,reason} = body;
    if (!Number.isSafeInteger(lossQuantity) || lossQuantity < 1 || !Number.isSafeInteger(expectedStock) || lossQuantity > expectedStock || typeof reason !== "string" || !reason.trim() || reason.length > 500) return json({error:"INVALID_LOSS",message:"请填写有效的盘亏数量及原因"},400);
    if (user.source === "preview") return json({ok:true,stock:expectedStock-lossQuantity});
    if (!env.DB) return json({error:"DATABASE_NOT_CONFIGURED"},503);
    const result = await env.DB.prepare("UPDATE items SET stock=stock-?,updated_at=CURRENT_TIMESTAMP,movement_source='loss',movement_ref=NULL,movement_actor=?,movement_reason=? WHERE id=? AND warehouse_id=1 AND stock=? AND EXISTS(SELECT 1 FROM available_warehouse_inventory WHERE warehouse_id=1 AND item_id=items.id AND available>=?)")
      .bind(lossQuantity,user.id,reason.trim(),id,expectedStock,lossQuantity).run();
    if (!result.meta.changes) return json({error:"STALE_STOCK",message:"库存已变化或一号仓可用数量不足，请重新核对"},409);
    return json({ok:true,stock:expectedStock-lossQuantity});
  }
  if (body.stock != null && (!Number.isSafeInteger(body.stock) || body.stock < 0 ||
      !Number.isSafeInteger(body.expectedStock) || typeof body.reason !== "string" || !body.reason.trim())) {
    return json({ error:"INVALID_ADJUSTMENT",message:"盘点库存必须是非负整数，并填写调整原因" },400);
  }
  const access=itemClaimAccess(body);
  if (!access) return json({error:"INVALID_ITEM_ACCESS",message:"请选择领用范围，指定人员时请填写钉钉 UserID"},400);
  if (body.safetyStock != null && (!Number.isSafeInteger(body.safetyStock) || body.safetyStock < 0)) return json({ error:"INVALID_STOCK",message:"安全库存必须是非负整数" },400);
  if ((user.source === "preview"&&!env.LOCAL_PREVIEW_DB) || !env.DB) return json({ ok:true,id,...body });
  const warehouseId=requestedWarehouseId(body);
  const subcategoryId=body.subcategoryId??null;
  const update=env.DB.prepare(`UPDATE items SET name=COALESCE(?,name),unit=COALESCE(?,unit),sku=CASE WHEN ? THEN ? ELSE sku END,
    subcategory_id=COALESCE(?,subcategory_id),safety_stock=COALESCE(?,safety_stock),claim_access=COALESCE(?,claim_access),
    claim_user_ids=COALESCE(?,claim_user_ids),updated_at=CURRENT_TIMESTAMP
    WHERE id=? AND warehouse_id=? AND (? IS NULL OR EXISTS(
      SELECT 1 FROM subcategories s JOIN categories c ON c.id=s.category_id
      WHERE s.id=? AND s.active=1 AND c.active=1 AND s.warehouse_id=items.warehouse_id AND c.warehouse_id=items.warehouse_id))`)
    .bind(body.name??null,body.unit??null,Number(Object.hasOwn(body,"sku")),body.sku||null,subcategoryId,
      body.safetyStock??null,access.mode??null,access.users??null,id,warehouseId,subcategoryId,subcategoryId);
  const statements=[update];
  if (body.stock!=null) statements.push(env.DB.prepare(`INSERT INTO warehouse_stock_adjustments
    (warehouse_id,item_id,before_quantity,after_quantity,reason,actor_id)
    SELECT ?,?,?,?,?,? WHERE changes()=1`).bind(warehouseId,id,body.expectedStock,body.stock,body.reason.trim(),user.id));
  try {
    const [result]=await env.DB.batch(statements);
    if (!result.meta.changes) return json({error:"INVALID_CATEGORY",message:"物品或所属分类已变化，请刷新后重试"},409);
  } catch (error) {
    if (/WAREHOUSE_STOCK/.test(error.message)) return json({error:"STALE_STOCK",message:"分仓数量或预占已变化，请刷新后重试"},409);
    if (/UNIQUE constraint/.test(error.message)) return json({error:"DUPLICATE_ITEM",message:"该分类已有同名物品或编号重复"},409);
    throw error;
  }
  return json({ ok:true,id });
}

async function maintainCatalog(request, env, user) {
  requireAdmin(user,"inventory"); const body = await request.json();
  if ((user.source === "preview" && !env.LOCAL_PREVIEW_DB) || !env.DB) return json({ ok: true, id: Date.now() });
  await ensureSeedData(env.DB,env.PRODUCTION_LOCAL);
  const warehouseId=requestedWarehouseId(body);
  if (!(await env.DB.prepare("SELECT id FROM warehouses WHERE id=? AND active=1").bind(warehouseId).first()))
    return json({error:"INVALID_WAREHOUSE",message:"请选择有效的仓库"},400);
  if (body.action==="deleteCategory" || body.action==="deleteSubcategory") {
    const {id}=body;
    if (!Number.isSafeInteger(id) || id<1) return json({error:"INVALID_CATEGORY",message:"请选择有效的分类"},400);
    const db=env.DB;
    const category=body.action==="deleteCategory";
    const result=category
      ? await db.prepare("UPDATE categories SET active=0,employee_visible=0 WHERE id=? AND warehouse_id=?").bind(id,warehouseId).run()
      : await db.prepare("UPDATE subcategories SET active=0 WHERE id=? AND warehouse_id=?").bind(id,warehouseId).run();
    if (!result.meta.changes) return json({error:"NOT_FOUND",message:labelForCatalog(category)+"不存在"},404);
    return json({ok:true});
  }
  if (body.action === "setCategoryVisibility") {
    const result=await env.DB.prepare("UPDATE categories SET employee_visible=? WHERE id=? AND active=1 AND warehouse_id=?").bind(body.visible === true ? 1 : 0,Number(body.id),warehouseId).run();
    if (!result.meta.changes) return json({error:"NOT_FOUND",message:"大类不存在"},404);
    return json({ ok:true });
  }
  if (["createCategory","createSubcategory","updateCategory","updateSubcategory"].includes(body.action)) {
    return await saveCatalogGroup(env.DB,body);
  }
  if (body.action === "createItem" && (![body.stock,body.safetyStock].every((n) => Number.isSafeInteger(n) && n >= 0) || !Number.isSafeInteger(body.subcategoryId) || body.subcategoryId < 1)) return json({error:"INVALID_ITEM",message:"请选择小类并填写非负整数库存"},400);
  if (body.action === "createItem") {
    const access=itemClaimAccess(body);
    if (!access) return json({error:"INVALID_ITEM_ACCESS",message:"请选择领用范围，指定人员时请填写钉钉 UserID"},400);
    const insert=env.DB.prepare(`INSERT INTO items(subcategory_id,name,sku,unit,stock,safety_stock,warehouse_id,storage_warehouse_id,movement_actor,claim_access,claim_user_ids)
      SELECT s.id,?,?,?,?,?,?,?,?,?,? FROM subcategories s JOIN categories c ON c.id=s.category_id
      WHERE s.id=? AND s.warehouse_id=? AND c.active=1 AND c.warehouse_id=? AND s.active=1`)
      .bind(body.name,body.sku||null,body.unit||"个",body.stock,body.safetyStock,warehouseId,warehouseId,user.id,access.mode??"open",access.users??"[]",body.subcategoryId,warehouseId,warehouseId);
    const statements=[insert];
    if (warehouseId!==1) statements.push(env.DB.prepare(`INSERT INTO warehouse_stock(warehouse_id,item_id,quantity)
      SELECT warehouse_id,id,stock FROM items WHERE warehouse_id=? AND subcategory_id=? AND name=? AND changes()=1`)
      .bind(warehouseId,body.subcategoryId,body.name));
    const [result]=await env.DB.batch(statements);
    if (!result.meta.changes) return json({error:"NOT_FOUND",message:"所属分类不存在或已删除"},404);
  }
  return json({ ok: true });
}

async function saveCatalogGroup(db, body) {
  const major=body.action.endsWith("Category");
  const editing=body.action.startsWith("update");
  const label=major ? "大类" : "小类";
  const warehouseId=requestedWarehouseId(body);
  const name=typeof body.name==="string" ? body.name.trim() : "";
  const sortOrder=body.sortOrder ?? 0;
  const employeeVisible=typeof body.employeeVisible==="boolean" ? Number(body.employeeVisible) : null;
  if (major && body.generateClaimQr!==undefined && typeof body.generateClaimQr!=="boolean")
    return json({error:"INVALID_CATEGORY",message:"请选择是否生成申领二维码"},400);
  if (!name || name.length>80 || !Number.isSafeInteger(sortOrder) ||
      (editing && (!Number.isSafeInteger(body.id) || body.id<1)) ||
      (major && body.employeeVisible!=null && employeeVisible===null)) {
    return json({error:"INVALID_CATEGORY",message:"请填写 1–80 字的分类名称和整数排序"},400);
  }
  if (!(await db.prepare("SELECT id FROM warehouses WHERE id=? AND active=1").bind(warehouseId).first()))
    return json({error:"INVALID_WAREHOUSE",message:"请选择有效的仓库"},400);
  const table=major ? "categories" : "subcategories";
  const categoryId=Number(body.categoryId);
  let result;
  if (editing) {
    const row=await db.prepare(`SELECT * FROM ${table} WHERE id=? AND warehouse_id=? AND active=1`).bind(body.id,warehouseId).first();
    if (!row) return json({error:"NOT_FOUND",message:label+"不存在"},404);
    const parent=major ? " AND other.active=1 AND other.warehouse_id=current.warehouse_id" : " AND other.category_id=current.category_id";
    const visibility=major ? ",employee_visible=COALESCE(?,employee_visible)"+(body.generateClaimQr===true?",generate_claim_qr=1":"") : "";
    result=await db.prepare(`UPDATE ${table} AS current SET name=?,sort_order=?${visibility}
      WHERE id=? AND active=1 AND warehouse_id=? AND NOT EXISTS (SELECT 1 FROM ${table} AS other WHERE other.name=? AND other.id<>current.id${parent})`)
      .bind(name,sortOrder,...(major?[employeeVisible]:[]),body.id,warehouseId,name).run();
  } else {
    const rawCode=body.code || (major ? "category-" : "subcategory-")+crypto.randomUUID();
    const code=scopedCategoryCode(warehouseId,rawCode);
    if (typeof code!=="string" || !/^[\w-]{1,150}$/.test(code)) return json({error:"INVALID_CATEGORY",message:"分类编码只能填写字母、数字、横线或下划线"},400);
    if (major && (["welcome-kit","custom-items"].includes(code) || code.startsWith("qr-")))
      return json({error:"INVALID_CATEGORY",message:"分类编码与系统二维码编码冲突"},400);
    if (!major && (!Number.isSafeInteger(categoryId) || categoryId<1 ||
        !(await db.prepare("SELECT id FROM categories WHERE id=? AND warehouse_id=? AND active=1").bind(categoryId,warehouseId).first()))) {
      return json({error:"NOT_FOUND",message:"所属大类不存在"},404);
    }
    result=major
      ? await db.prepare("INSERT INTO categories(name,code,sort_order,employee_visible,warehouse_id,generate_claim_qr) SELECT ?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM categories WHERE (name=? AND active=1 AND warehouse_id=?) OR code=?)")
        .bind(name,code,sortOrder,employeeVisible??0,warehouseId,Number(body.generateClaimQr??true),name,warehouseId,code).run()
      : await db.prepare("INSERT INTO subcategories(category_id,name,code,sort_order,warehouse_id) VALUES (?,?,?,?,?) ON CONFLICT(category_id,name) DO NOTHING")
        .bind(categoryId,name,scopedCategoryCode(warehouseId,body.code||("subcategory-"+crypto.randomUUID())),sortOrder,warehouseId).run();
  }
  if (!result.meta.changes) return json({error:"DUPLICATE_CATEGORY",message:label+"名称或编码已被使用"},409);
  return json({ok:true});
}

async function importInventory(request, env, user) {
  requireAdmin(user,"inventory");
  const {rows,validateOnly=false,quantityMode}=await request.json();
  if (quantityMode==="warehouse") return importWarehouseInventory(env,user,rows,validateOnly);
  if (quantityMode!=null) return json({error:"INVALID_IMPORT",message:"导入方式已变化，请刷新页面后重试"},400);
  if (!Array.isArray(rows) || !rows.length || rows.length > 200 || rows.some((row) =>
    ![row?.category,row?.subcategory,row?.name].every((value) => typeof value === "string" && value.trim()) ||
    !Number.isSafeInteger(row.stock) || row.stock < 0 || !Number.isSafeInteger(row.safetyStock) || row.safetyStock < 0 ||
    (row.sku != null && (typeof row.sku !== "string" || row.sku.trim().length > 80)) ||
      (row.warehouseName != null && (typeof row.warehouseName !== "string" || row.warehouseName.trim().length > 80)) ||
    (row.storageLocation != null && (typeof row.storageLocation !== "string" || row.storageLocation.trim().length > 120)) ||
    (row.expectedOfficeStock != null && (!Number.isSafeInteger(row.expectedOfficeStock) || row.expectedStock===null)) ||
    (row.expectedStock !== null && (!Number.isSafeInteger(row.expectedStock) || row.createOnly===true)))) {
    return json({ error:"INVALID_IMPORT",message:"每批导入 1–200 行，库存须为非负整数" },400);
  }
  const keys = rows.map((row) => JSON.stringify([row.category,row.subcategory,row.name]));
  if (new Set(keys).size !== keys.length) return json({ error:"DUPLICATE_IMPORT",message:"同一物品在一批导入中只能出现一次" },400);
  if (user.source === "preview" || !env.DB)
    return json(validateOnly?{ok:true,issues:[],demo:true}:{ok:true,imported:rows.length,demo:true});
  const db = env.DB;
  if (await db.prepare("SELECT 1 FROM categories WHERE warehouse_id<>1 LIMIT 1").first())
    return json({error:"STALE_IMPORT",message:"已启用分仓分类，请刷新页面后使用分仓模板导入"},409);
  const warehouses=(await db.prepare("SELECT id,name FROM warehouses WHERE active=1").all()).results;
  const warehouseIds=new Map(warehouses.map(row=>[row.name,row.id]));
  const unknownWarehouse=rows.find(row=>row.warehouseName?.trim() && !warehouseIds.has(row.warehouseName.trim()));
  if (unknownWarehouse) return json({error:"INVALID_WAREHOUSE",message:"物品「"+unknownWarehouse.name+"」请选择有效的记账仓库"},400);
  if (rows.some(row=>row.createOnly===true && !warehouseIds.has(row.warehouseName?.trim())))
    return json({error:"INVALID_WAREHOUSE",message:"批量新增需要注明期初库存所在的仓库"},400);
  const categories=JSON.stringify([...new Set(rows.map((row)=>row.category))]);
  const archived=await db.prepare(`SELECT c.name FROM categories c WHERE c.active=0
    AND c.name IN (SELECT value FROM json_each(?)) AND NOT EXISTS (SELECT 1 FROM categories live WHERE live.name=c.name AND live.active=1) LIMIT 1`).bind(categories).first();
  if (archived) return json({error:"CATEGORY_ARCHIVED",message:"分类「"+archived.name+"」已删除，请调整导入文件中的分类"},409);
  const requested=JSON.stringify(rows.map(({category,subcategory,name})=>({category,subcategory,name})));
  const archivedSubcategory=await db.prepare(`SELECT s.name FROM json_each(?) row
    JOIN categories c ON c.name=json_extract(row.value,'$.category') AND c.active=1
    JOIN subcategories s ON s.category_id=c.id AND s.name=json_extract(row.value,'$.subcategory') AND s.active=0 LIMIT 1`).bind(requested).first();
  if (archivedSubcategory) return json({error:"CATEGORY_ARCHIVED",message:"小类「"+archivedSubcategory.name+"」已删除，请调整导入文件中的分类"},409);
  const archivedItem=await db.prepare(`SELECT i.name FROM json_each(?) row
    JOIN categories c ON c.name=json_extract(row.value,'$.category') AND c.active=1
    JOIN subcategories s ON s.category_id=c.id AND s.name=json_extract(row.value,'$.subcategory') AND s.active=1
    JOIN items i ON i.subcategory_id=s.id AND i.name=json_extract(row.value,'$.name') AND i.active=0 LIMIT 1`).bind(requested).first();
  if (archivedItem) return json({error:"ITEM_ARCHIVED",message:"物品「"+archivedItem.name+"」已删除，请从导入文件中移除该行"},409);
  if (validateOnly===true) {
    const {results}=await db.prepare(`WITH batch AS (
      SELECT CAST(key AS INTEGER) AS row_index,json_extract(value,'$.category') AS category,
        json_extract(value,'$.subcategory') AS subcategory,json_extract(value,'$.name') AS name,
        json_extract(value,'$.expectedStock') AS expected,json_extract(value,'$.stock') AS stock,
        json_extract(value,'$.expectedOfficeStock') AS expected_office
      FROM json_each(?)
    ), checks AS (
      SELECT b.row_index,b.expected,b.stock,b.expected_office,i.id,i.stock AS current,a.quantity AS office,
        COALESCE((SELECT SUM(quantity) FROM warehouse_stock WHERE item_id=i.id),0) AS split_stock,
        COALESCE(a.held,0) AS office_held
      FROM batch b LEFT JOIN categories c ON c.id=(SELECT MIN(id) FROM categories WHERE name=b.category AND active=1)
      LEFT JOIN subcategories s ON s.category_id=c.id AND s.name=b.subcategory AND s.active=1
      LEFT JOIN items i ON i.subcategory_id=s.id AND i.name=b.name AND i.active=1
      LEFT JOIN available_warehouse_inventory a ON a.warehouse_id=1 AND a.item_id=i.id
    ) SELECT row_index,CASE WHEN current IS NOT expected OR (expected_office IS NOT NULL AND office IS NOT expected_office)
      THEN 'stock-changed' ELSE 'stock-committed' END AS reason
      FROM checks WHERE current IS NOT expected OR (expected_office IS NOT NULL AND office IS NOT expected_office)
        OR (id IS NOT NULL AND stock<split_stock+office_held)
      ORDER BY row_index`).bind(JSON.stringify(rows)).all();
    return json({ok:true,issues:results.map(({row_index,reason})=>({
      index:row_index,
      message:reason==="stock-changed"?"库存或物品档案已变化，请重新预览":"目标库存小于其他仓现有库存与办公室预占量之和，请先核对分仓账"
    }))});
  }
  const batchId = crypto.randomUUID();
  const statements = [];
  const categorySql = "(SELECT MIN(id) FROM categories WHERE name=? AND active=1)";
  const subSql = "(SELECT id FROM subcategories WHERE category_id=" + categorySql + " AND name=? AND active=1)";
  for (const row of rows) {
    const suppliedSku=row.sku?.trim() || null;
    const generatedSku="LW-"+crypto.randomUUID().replaceAll("-","").slice(0,16).toUpperCase();
    const chosenWarehouse=warehouseIds.get(row.warehouseName?.trim())??null;
    const defaultWarehouse=row.storageLocation?.trim()?null:warehouses.find(row=>row.id!==1)?.id??warehouses.find(row=>row.id===1)?.id??null;
    const openingWarehouse=chosenWarehouse??defaultWarehouse;
    statements.push(
      db.prepare("INSERT INTO categories(name,code) SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name=? AND active=1)").bind(row.category,"import-"+crypto.randomUUID(),row.category),
      db.prepare("INSERT INTO subcategories(category_id,name,code) VALUES ("+categorySql+",?,?) ON CONFLICT(category_id,name) DO NOTHING").bind(row.category,row.subcategory,"import-"+crypto.randomUUID()),
      db.prepare(`INSERT INTO items(subcategory_id,name,sku,unit,stock,safety_stock,storage_location,storage_warehouse_id,movement_source,movement_ref,movement_actor,movement_reason)
        VALUES (${subSql},?,?,?,CASE WHEN ? IS NULL OR EXISTS (SELECT 1 FROM items WHERE subcategory_id=${subSql} AND name=?) THEN ? ELSE NULL END,?,?,?,'import',?,?,?)
        ON CONFLICT(subcategory_id,name) DO UPDATE SET
          sku=COALESCE(?,CASE WHEN NULLIF(TRIM(items.sku),'') IS NOT NULL THEN items.sku END,excluded.sku),unit=COALESCE(?,items.unit),
          stock=CASE WHEN items.stock=? AND items.active=1 AND (? IS NULL OR ?=(
            SELECT quantity FROM warehouse_inventory WHERE warehouse_id=1 AND item_id=items.id
          )) THEN excluded.stock ELSE NULL END,
          safety_stock=excluded.safety_stock,storage_location=COALESCE(excluded.storage_location,items.storage_location),updated_at=CURRENT_TIMESTAMP,movement_source='import',
          storage_warehouse_id=COALESCE(?,items.storage_warehouse_id),
          movement_ref=excluded.movement_ref,movement_actor=excluded.movement_actor,movement_reason=excluded.movement_reason`)
        .bind(row.category,row.subcategory,row.name,suppliedSku||generatedSku,row.unit || "个",row.expectedStock,
          row.category,row.subcategory,row.name,row.stock,row.safetyStock,row.storageLocation?.trim() || null,openingWarehouse,
          batchId,user.id,"批量库存导入",suppliedSku,row.unit?.trim()||null,row.expectedStock,
          row.expectedOfficeStock??null,row.expectedOfficeStock??null,chosenWarehouse),
    );
    if (row.expectedStock===null && openingWarehouse>1) statements.push(
      db.prepare("INSERT INTO warehouse_stock(warehouse_id,item_id,quantity) SELECT ?,id,? FROM items WHERE subcategory_id="+subSql+" AND name=?")
        .bind(openingWarehouse,row.stock,row.category,row.subcategory,row.name)
    );
  }
  try {
    await db.batch(statements);
  } catch (error) {
    if (!/items.stock|WAREHOUSE_STOCK/.test(String(error.message))) throw error;
    return json({ error:"STALE_IMPORT",message:"库存已变化，请刷新并重新预览导入文件" },409);
  }
  return json({ ok:true,imported:rows.length,batchId });
}

async function importWarehouseInventory(env,user,rows,validateOnly) {
  const names=["category","subcategory","name","warehouseName"];
  if (!Array.isArray(rows)||!rows.length||rows.length>200||rows.some(row=>
    !names.every(key=>typeof row?.[key]==="string"&&row[key].trim()===row[key]&&row[key]) ||
    !Number.isSafeInteger(row.stock)||row.stock<0||!Number.isSafeInteger(row.safetyStock)||row.safetyStock<0 ||
    typeof row.unit!=="string"||row.unit.length>12||typeof row.sku!=="string"||row.sku.length>80 ||
    (row.expectedItemId===null ? row.expectedWarehouseStock!==null :
      !Number.isSafeInteger(row.expectedItemId)||row.expectedItemId<1||!Number.isSafeInteger(row.expectedWarehouseStock))))
    return json({error:"INVALID_IMPORT",message:"请提交 1–200 行，数量须为非负整数"},400);
  const keys=rows.map(row=>JSON.stringify([row.warehouseName,row.category,row.subcategory,row.name]));
  if (new Set(keys).size!==keys.length)
    return json({error:"DUPLICATE_IMPORT",message:"同一物品在一批导入中只能出现一次"},400);
  if (!env.DB||(user.source==="preview"&&!env.LOCAL_PREVIEW_DB)) return json({error:"READ_ONLY",message:"当前账套只供查看"},403);
  const db=env.DB;
  const scopeSql=warehouseName=>`SELECT CASE WHEN EXISTS(SELECT 1 FROM categories own WHERE own.warehouse_id=wh.id AND own.active=1)
    THEN wh.id ELSE 1 END FROM warehouses wh WHERE wh.name=${warehouseName} AND wh.active=1`;
  const subcategorySql=`SELECT s.id FROM subcategories s JOIN categories c ON c.id=s.category_id
    WHERE c.name=? AND s.name=? AND c.active=1 AND s.active=1
      AND s.warehouse_id=c.warehouse_id AND c.warehouse_id=(${scopeSql("?")})
    ORDER BY c.id,s.id LIMIT 1`;
  const warehouseSql="SELECT id FROM warehouses WHERE name=? AND active=1";
  const issues=[];
  const statements=[];
  const batchLines=[];
  const batchId=crypto.randomUUID();
  const {results:targets}=await db.prepare(`WITH batch AS (
    SELECT CAST(key AS INTEGER) AS row_index, json_extract(value,'$.category') AS category,
      json_extract(value,'$.subcategory') AS subcategory, json_extract(value,'$.name') AS name,
      json_extract(value,'$.warehouseName') AS warehouse FROM json_each(?)
  )
  SELECT s.id AS subcategory_id,w.id AS warehouse_id,i.id AS item_id,i.active,i.unit,i.sku,a.quantity,a.held FROM batch b
  LEFT JOIN subcategories s ON s.id=(
    SELECT child.id FROM subcategories child JOIN categories c ON c.id=child.category_id
    WHERE c.name=b.category AND child.name=b.subcategory AND c.active=1 AND child.active=1
      AND child.warehouse_id=c.warehouse_id AND c.warehouse_id=(${scopeSql("b.warehouse")})
    ORDER BY c.id,child.id LIMIT 1
  )
  LEFT JOIN warehouses w ON w.id=(SELECT id FROM warehouses WHERE name=b.warehouse AND active=1)
  LEFT JOIN items i ON i.subcategory_id=s.id AND i.name=b.name
    AND (i.warehouse_id=w.id OR (s.warehouse_id<>w.id AND i.warehouse_id=s.warehouse_id))
  LEFT JOIN available_warehouse_inventory a ON a.warehouse_id=w.id AND a.item_id=i.id
  ORDER BY b.row_index`).bind(JSON.stringify(rows.map(({category,subcategory,name,warehouseName})=>
    ({category,subcategory,name,warehouseName})))).all();
  for (const [index,row] of rows.entries()) {
    const category=[row.category,row.subcategory];
    const target=targets[index];
    const message=!target.subcategory_id?"分类不存在或已停用":
      !target.warehouse_id?"仓库不存在或已停用":
      target.item_id && !target.active && row.restoreInactive!==true?"物品已停用，请在预览中确认恢复":
      (target.item_id??null)!==row.expectedItemId || (target.quantity??null)!==row.expectedWarehouseStock?"物品或分仓库存已变化":
      target.held>row.stock?"目标数量小于该仓已预占数量":
      target.unit && row.unit && target.unit!==row.unit?"单位与已有档案不一致":
      target.sku && row.sku && target.sku!==row.sku?"SKU 与已有档案不一致":"";
    if (message) { issues.push({index,message}); continue; }
    if (validateOnly) continue;
    if (target.item_id) {
      if (!target.active && row.restoreInactive===true) statements.push(db.prepare("UPDATE items SET active=1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND active=0").bind(target.item_id));
      batchLines.push({itemId:target.item_id,warehouseId:target.warehouse_id,before:row.expectedWarehouseStock,after:row.stock,
        restored:!target.active,unitFilled:row.unit&&!target.unit?row.unit:null,oldUnit:target.unit});
      statements.push(db.prepare(`INSERT INTO warehouse_stock_adjustments(warehouse_id,item_id,before_quantity,after_quantity,reason,actor_id)
        VALUES ((${warehouseSql}),(SELECT i.id FROM items i WHERE i.subcategory_id=(${subcategorySql})
          AND i.id=? AND i.name=? AND i.active=1 AND (i.unit='' OR ?='' OR i.unit=?)
          AND (i.sku IS NULL OR i.sku='' OR ?='' OR i.sku=?)),?,?,?,?)`)
        .bind(row.warehouseName,...category,row.warehouseName,target.item_id,row.name,row.unit,row.unit,row.sku,row.sku,
          row.expectedWarehouseStock,row.stock,"Excel/CSV 库存覆盖 · "+batchId,user.id));
      if (row.unit && !target.unit) statements.push(db.prepare(
        "UPDATE items SET unit=? WHERE id=? AND TRIM(COALESCE(unit,''))=''"
      ).bind(row.unit,target.item_id));
    } else {
      const sku=row.sku||"LW-"+crypto.randomUUID().replaceAll("-","").slice(0,16).toUpperCase();
      batchLines.push({sku,warehouseId:target.warehouse_id,before:0,after:row.stock,created:true});
      statements.push(db.prepare(`INSERT INTO items(subcategory_id,name,sku,unit,stock,safety_stock,warehouse_id,storage_warehouse_id,
          movement_source,movement_ref,movement_actor,movement_reason)
        VALUES (CASE WHEN (${warehouseSql}) IS NOT NULL THEN (${subcategorySql}) END,?,?,?,?,?,(${warehouseSql}),(${warehouseSql}),
          'import',?,?,?)`).bind(row.warehouseName,...category,row.warehouseName,row.name,sku,row.unit||"个",0,row.safetyStock,
          row.warehouseName,row.warehouseName,batchId,user.id,"批量导入新物品"));
      statements.push(db.prepare(`INSERT INTO warehouse_stock_adjustments(warehouse_id,item_id,before_quantity,after_quantity,reason,actor_id)
        VALUES (?,(SELECT id FROM items WHERE sku=?),0,?,?,?)`).bind(target.warehouse_id,sku,row.stock,"Excel/CSV 库存覆盖 · "+batchId,user.id));
    }
  }
  if (validateOnly) return json({ok:true,issues});
  if (issues.length) return json({error:"STALE_IMPORT",message:"库存导入条件已变化，请重新预览",issues},409);
  statements.push(db.prepare(`INSERT INTO stock_import_batches(id,actor_id,lines)
    SELECT ?,?,json_group_array(json_object('itemId',i.id,'name',i.name,'warehouseId',j.value->>'warehouseId',
      'before',j.value->>'before','after',j.value->>'after','created',COALESCE(j.value->>'created',0),
      'restored',COALESCE(j.value->>'restored',0),'unitFilled',j.value->>'unitFilled','oldUnit',j.value->>'oldUnit',
      'movementId',COALESCE((SELECT max(id) FROM inventory_movements x WHERE x.item_id=i.id),0),
      'transferId',COALESCE((SELECT max(id) FROM warehouse_transfers t WHERE t.item_id=i.id),0)))
    FROM json_each(?) j JOIN items i ON i.id=j.value->>'itemId' OR i.sku=j.value->>'sku'`)
    .bind(batchId,user.id,JSON.stringify(batchLines)));
  try {
    await db.batch(statements);
  } catch (error) {
    if (!/WAREHOUSE_STOCK|constraint/i.test(String(error.message))) throw error;
    return json({error:"STALE_IMPORT",message:"分仓库存、预占或物品已变化，整批未写入",issues:[]},409);
  }
  return json({ok:true,imported:rows.length,batchId});
}

async function stockImportHistory(request,env,user,url) {
  requireAdmin(user,"inventory");
  if (!env.DB || user.source!=="dingtalk") return json({error:"READ_ONLY"},403);
  const db=env.DB;
  let page=Math.max(1,Number.parseInt(url.searchParams.get("page")||"1",10)||1);
  if (request.method==="GET") {
    const {total}=await db.prepare("SELECT count(*) AS total FROM stock_import_batches").first();
    page=Math.min(page,Math.max(1,Math.ceil(total/25)));
    const {results}=await db.prepare(`SELECT b.*,COALESCE(u.name,b.actor_id) AS actor FROM stock_import_batches b
      LEFT JOIN users u ON u.user_id=b.actor_id ORDER BY b.posted_at DESC,b.rowid DESC LIMIT 25 OFFSET ?`).bind((page-1)*25).all();
    return json({page,total,rows:results.map(row=>({...row,lines:JSON.parse(row.lines)}))});
  }
  const {id,reason}=await request.json();
  if (!validShortText(id,64)||!validShortText(reason,500)||!reason.trim()) return json({error:"INVALID_REVERSAL"},400);
  const batch=await db.prepare(`SELECT b.* FROM stock_import_batches b WHERE b.id=? AND b.reversed_at IS NULL
    AND NOT EXISTS(SELECT 1 FROM stock_month_closures m WHERE m.month=strftime('%Y-%m',b.posted_at,'+8 hours'))`).bind(id).first();
  if (!batch) return json({error:"IMPORT_LOCKED",message:"批次不存在、已撤销或已结账"},409);
  const payload=JSON.parse(batch.lines).filter(line=>line.before!==line.after||line.created||line.restored||line.unitFilled);
  const checks=await db.prepare(`SELECT j.value->>'name' AS name FROM json_each(?) j
    LEFT JOIN available_warehouse_inventory w ON w.item_id=j.value->>'itemId' AND w.warehouse_id=j.value->>'warehouseId'
    WHERE w.item_id IS NULL OR w.quantity<>j.value->>'after' OR w.held>j.value->>'before'
      OR EXISTS(SELECT 1 FROM inventory_movements m WHERE m.item_id=w.item_id AND m.id>j.value->>'movementId')
      OR EXISTS(SELECT 1 FROM warehouse_transfers t WHERE t.item_id=w.item_id AND t.id>j.value->>'transferId')`).bind(JSON.stringify(payload)).all();
  if (checks.results.length) return json({error:"IMPORT_CHANGED",message:"已有后续库存业务，整批未撤销。请核对："+checks.results.slice(0,6).map(row=>row.name).join("、")},409);
  if (payload.some(line=>line.before<0)) return json({error:"IMPORT_NEGATIVE",message:"批次原账包含负库存，请先核对原账并单独调整"},409);
  const entries=payload.filter(line=>line.before!==line.after).map(line=>db.prepare(`INSERT INTO warehouse_stock_adjustments
    (warehouse_id,item_id,before_quantity,after_quantity,reason,actor_id) VALUES (?,?,?,?,?,?)`)
    .bind(line.warehouseId,line.itemId,line.after,line.before,"撤销库存导入 "+id+" · "+reason.trim(),user.id));
  const archive=db.prepare(`UPDATE items SET active=0,updated_at=CURRENT_TIMESTAMP WHERE id IN
    (SELECT value->>'itemId' FROM json_each(?) WHERE value->>'created'=1) AND stock=0`).bind(JSON.stringify(payload));
  const metadata=payload.flatMap(line=>[
    ...(line.restored?[db.prepare("UPDATE items SET active=0,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(line.itemId)]:[]),
    ...(line.unitFilled?[db.prepare("UPDATE items SET unit=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND unit=?").bind(line.oldUnit??"",line.itemId,line.unitFilled)]:[])
  ]);
  const finish=db.prepare("UPDATE stock_import_batches SET reversed_at=CURRENT_TIMESTAMP,reversed_by=?,reversal_reason=? WHERE id=? AND reversed_at IS NULL")
    .bind(user.id,reason.trim(),id);
  await db.batch([...entries,archive,...metadata,finish]);
  return json({ok:true});
}

async function importWarehouseCount(request,env,user) {
  requireAdmin(user,"inventory");
  if (!env.DB || (user.source==="preview"&&!env.LOCAL_PREVIEW_DB)) return json({error:"READ_ONLY",message:"当前账套只供查看"},403);
  const {warehouseId,rows,reason}=await request.json();
  if (!Number.isSafeInteger(warehouseId)||warehouseId<1 || !Array.isArray(rows)||!rows.length||rows.length>200 ||
      typeof reason!=="string"||!reason.trim()||reason.length>500 ||
      rows.some(row=>!Number.isSafeInteger(row?.itemId)||row.itemId<1||
        !Number.isSafeInteger(row.expected)||!Number.isSafeInteger(row.quantity)||row.quantity<0||
        typeof row.recorded!=="boolean") || new Set(rows.map(row=>row.itemId)).size!==rows.length)
    return json({error:"INVALID_WAREHOUSE_COUNT",message:"请填写有效的仓库、盘点数量和原因，每次最多 200 项"},400);
  const db=env.DB;
  const payload=JSON.stringify(rows);
  const inputs=`WITH inputs AS (
    SELECT json_extract(value,'$.itemId') AS item_id,json_extract(value,'$.expected') AS expected,
      json_extract(value,'$.quantity') AS quantity,json_extract(value,'$.recorded') AS recorded
    FROM json_each(?)
  ), checked AS (
    SELECT n.*,a.quantity AS current,a.held,
      (a.warehouse_id=1 OR EXISTS(SELECT 1 FROM warehouse_stock b WHERE b.warehouse_id=a.warehouse_id AND b.item_id=a.item_id)) AS current_recorded
    FROM inputs n LEFT JOIN available_warehouse_inventory a ON a.warehouse_id=? AND a.item_id=n.item_id
    LEFT JOIN items i ON i.id=n.item_id AND i.active=1
    LEFT JOIN subcategories s ON s.id=i.subcategory_id AND s.active=1
    LEFT JOIN categories c ON c.id=s.category_id AND c.active=1
    WHERE c.id IS NOT NULL AND (i.warehouse_id=? OR i.storage_warehouse_id=a.warehouse_id OR a.quantity<>0 OR
      EXISTS(SELECT 1 FROM warehouse_stock ws WHERE ws.warehouse_id=a.warehouse_id AND ws.item_id=i.id))
  )`;
  try {
    // Every row enters one statement. A stale row aborts the whole batch.
    const result=await db.prepare(inputs+` INSERT INTO warehouse_stock_adjustments
        (warehouse_id,item_id,before_quantity,after_quantity,reason,actor_id)
      SELECT ?,CASE WHEN c.current=n.expected AND c.held<=n.quantity AND c.current_recorded=n.recorded THEN n.item_id END,
        n.expected,n.quantity,?,? FROM inputs n LEFT JOIN checked c USING(item_id)`)
      .bind(payload,warehouseId,warehouseId,warehouseId,reason.trim(),user.id).run();
    return json({ok:true,count:result.meta.changes});
  } catch (error) {
    if (!/WAREHOUSE_STOCK|warehouse_stock_adjustments.item_id|FOREIGN KEY/.test(String(error.message))) throw error;
    const conflicts=(await db.prepare(inputs+` SELECT n.item_id FROM inputs n LEFT JOIN checked c USING(item_id)
      WHERE c.current IS NULL OR c.current<>n.expected OR c.held>n.quantity OR c.current_recorded<>n.recorded`)
      .bind(payload,warehouseId,warehouseId).all()).results.map(row=>row.item_id);
    return json({error:"STALE_WAREHOUSE_COUNT",message:"分仓库存或预占已变化，请重新下载模板核对后再提交",itemIds:conflicts},409);
  }
}

function demoPayload(user) {
  const inventory = [...seedItems, [10, 6, "办公笔记本电脑", "PC-001", "台", 5, 2]].map(([id, subcategoryId, name, sku, unit, stock, safety]) => {
    const sub = seedSubcategories.find((row) => row[0] === subcategoryId); const category = seedCatalog.find((row) => row[0] === sub[1]);
    return { id, name, sku, unit, stock: id === 6 ? -4 : id === 7 ? 0 : stock, safety_stock: safety, warehouse_id: 1, storage_warehouse_id: 1, subcategory_id: subcategoryId, subcategory_name: sub[2], category_id: category[0], category_name: category[1], category_code: category[2], updated_at: new Date().toISOString() };
  });
  return {
    user,
    categories:[...seedCatalog].sort((a,b) => a[3]-b[3]).map(([id,name,code]) => ({id,name,code,employee_visible:1,warehouse_id:1})),
    subcategories:seedSubcategories.map(([id,category_id,name]) => ({id,category_id,name,warehouse_id:1})),
    inventory,
    onboardingNeeded: false,
    claims: [
      { id: 101, item_id: 6, user_name: "周子涵", department_name: "人力资源部", item_name: "会议记录本", unit: "本", quantity: 2, status: "completed", category_name: "办公用品", subcategory_name: "办公文具", created_at: new Date().toISOString().slice(0, 19).replace("T", " ") },
      { id: 102, item_id: 5, user_name: "陈思远", department_name: "市场部", item_name: "黑色签字笔", unit: "支", quantity: 5, status: "completed", category_name: "办公用品", subcategory_name: "办公文具", created_at: new Date().toISOString().slice(0, 19).replace("T", " ") },
      { id: 103, item_id: 1, user_name: "王安琪", department_name: "产品部", item_name: "咖啡礼盒", unit: "盒", quantity: 1, status: "completed", category_name: "礼品", subcategory_name: "节日礼品", created_at: new Date().toISOString().slice(0, 19).replace("T", " ") },
    ],
    replenishments: [
      { id: 201, item_id: 5, item_name: "黑色签字笔", unit: "支", stock: 18, safety_stock: 100, suggested_quantity: 82, quantity: 100, status: "draft", category_name: "办公用品", subcategory_name: "办公文具" },
      { id: 202, item_id: 7, item_name: "A4 复印纸", unit: "包", stock: 0, safety_stock: 20, suggested_quantity: 20, quantity: 20, status: "draft", category_name: "办公用品", subcategory_name: "办公耗材" },
      { id: 203, item_id: 8, item_name: "牛皮纸文件袋", unit: "个", stock: 21, safety_stock: 50, suggested_quantity: 29, quantity: 50, status: "draft", category_name: "办公用品", subcategory_name: "办公耗材" },
    ],
    departments: [
      { department_name: "研发中心", employees: 42, total: 98 },
      { department_name: "人力资源部", employees: 16, total: 81 },
      { department_name: "客户成功部", employees: 24, total: 72 },
      { department_name: "市场部", employees: 18, total: 46 },
    ],
  };
}


