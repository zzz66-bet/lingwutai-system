const app = document.querySelector("#app");
const modalRoot = document.querySelector("#modal-root");
const toastNode = document.querySelector("#toast");

const OFFICE_WAREHOUSE_NAME = "行政办公室";
const STORAGE_WAREHOUSE_NAME = "行政仓库";

const state = {
  session: null,
  data: null,
  view: "dashboard",
  employeeTab: "home",
  previewRole: null,
  search: "",
};

const navItems = [
  ["dashboard", "home", "工作台"],
  ["claims", "clipboard", "领用记录"],
  ["inventory", "boxes", "库存与分类"],
  ["warehouse", "boxes", "仓库管理"],
  ["replenishment", "truck", "补货管理"],
  ["qrcodes", "scan", "领用二维码"],
  ["onboarding", "gift", "入职工具包"],
  ["departments", "chart", "领用统计"],
  ["accounting", "chart", "库存台账"],
  ["approvals","clipboard","申领确认"],
  ["settings","users","管理员设置"],
];

function icon(name, cls = "") {
  return `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function normalizeSearch(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase();
}

function searchTerms(value) {
  return normalizeSearch(value).trim().split(/\s+/).filter(Boolean);
}

function matchesSearch(terms,...fields) {
  const text=normalizeSearch(fields.join(" "));
  return terms.every(term=>text.includes(term));
}

function itemSearchFields(item) {
  return [item.name,item.sku,item.category_name,item.subcategory_name].filter(Boolean).join(" ");
}

function itemPickerOptions(items) {
  return items.map(item=>({value:String(item.id),label:item.name,detail:[item.subcategory_name,item.sku].filter(Boolean).join(" · "),search:itemSearchFields(item)}));
}

function searchPicker(id,label,options,value="",placeholder="",searchHint="输入关键词") {
  const selected=options.find(option=>option.value===value);
  return `<div class="search-picker" data-search-picker>
    <span id="${id}-label" class="search-picker-label">${escapeHTML(label)}</span>
    <input type="hidden" id="${id}" value="${escapeHTML(value)}">
    <button type="button" class="select search-picker-trigger" data-picker-trigger aria-expanded="false"
      aria-haspopup="listbox" aria-controls="${id}-options" aria-labelledby="${id}-label ${id}-value">
      <span id="${id}-value" data-picker-text>${escapeHTML(selected?.label||placeholder)}</span>${icon("chevron","icon-sm")}
    </button>
    <div class="search-picker-panel" data-picker-panel hidden>
      <div class="search-picker-input">${icon("search","icon-sm")}<input class="input" type="search" data-picker-search
        placeholder="${escapeHTML(searchHint)}" aria-label="搜索${escapeHTML(label)}" aria-controls="${id}-options"></div>
      <div class="search-picker-options" role="listbox" id="${id}-options" aria-labelledby="${id}-label">
        ${options.map(option=>`<button type="button" role="option" tabindex="-1" aria-selected="${option.value===value}" data-picker-option="${escapeHTML(option.value)}" data-picker-match="${escapeHTML(option.search||option.label)}"><span data-picker-name>${escapeHTML(option.label)}</span>${option.detail?`<small>${escapeHTML(option.detail)}</small>`:""}</button>`).join("")}
      </div>
      <p class="muted" data-picker-empty role="status" ${options.length?"hidden":""}>没有匹配的${escapeHTML(label)}</p>
    </div>
  </div>`;
}

function filterSearchPicker(input) {
  const picker=input.closest("[data-search-picker]");
  const terms=searchTerms(input.value);
  const options=[...picker.querySelectorAll("[data-picker-option]")];
  for (const option of options) option.hidden=!matchesSearch(terms,option.dataset.pickerMatch);
  picker.querySelector("[data-picker-empty]").hidden=options.some(option=>!option.hidden);
}

function setSearchPickerOpen(picker,open,returnFocus=false) {
  const trigger=picker.querySelector("[data-picker-trigger]");
  const panel=picker.querySelector("[data-picker-panel]");
  trigger.setAttribute("aria-expanded",String(open));
  panel.hidden=!open;
  if (open) {
    const input=panel.querySelector("[data-picker-search]");
    input.value="";
    filterSearchPicker(input);
    input.focus();
  } else if (returnFocus) trigger.focus();
}

function selectSearchPickerOption(option) {
  const picker=option.closest("[data-search-picker]");
  const input=picker.querySelector('input[type="hidden"]');
  const value=option.dataset.pickerOption;
  const changed=input.value!==value;
  input.value=value;
  picker.querySelector("[data-picker-text]").textContent=option.querySelector("[data-picker-name]").textContent;
  for (const row of picker.querySelectorAll("[data-picker-option]")) row.setAttribute("aria-selected",String(row===option));
  setSearchPickerOpen(picker,false,true);
  if (changed) input.dispatchEvent(new Event("change",{bubbles:true}));
}

document.addEventListener("click",event=>{
  const trigger=event.target.closest("[data-picker-trigger]");
  if (trigger) setSearchPickerOpen(trigger.closest("[data-search-picker]"),trigger.getAttribute("aria-expanded")==="false");
  const option=event.target.closest("[data-picker-option]");
  if (option) selectSearchPickerOption(option);
});

document.addEventListener("pointerdown",event=>{
  for (const trigger of document.querySelectorAll('[data-picker-trigger][aria-expanded="true"]')) {
    const picker=trigger.closest("[data-search-picker]");
    if (!picker.contains(event.target)) setSearchPickerOpen(picker,false);
  }
});

document.addEventListener("focusout",event=>{
  const picker=event.target.closest("[data-search-picker]");
  if (picker && event.relatedTarget && !picker.contains(event.relatedTarget)) setSearchPickerOpen(picker,false);
});

document.addEventListener("keydown",event=>{
  const picker=event.target.closest("[data-search-picker]");
  if (!picker || event.isComposing) return;
  const panel=picker.querySelector("[data-picker-panel]");
  const input=picker.querySelector("[data-picker-search]");
  if (panel.hidden) {
    if (event.key==="ArrowDown" || event.key==="ArrowUp") {
      event.preventDefault();
      setSearchPickerOpen(picker,true);
    }
    return;
  }
  if (event.key==="Escape") {
    event.preventDefault();
    event.stopPropagation();
    setSearchPickerOpen(picker,false,true);
    return;
  }
  const options=[...panel.querySelectorAll("[data-picker-option]:not([hidden])")];
  if (event.key==="Enter" && event.target===input) {
    event.preventDefault();
    if (options[0]) selectSearchPickerOption(options[0]);
  } else if (event.key==="ArrowDown" || event.key==="ArrowUp") {
    event.preventDefault();
    const index=options.indexOf(event.target);
    const next=event.key==="ArrowDown" ? Math.min(index+1,options.length-1) : index<0?options.length-1:index-1;
    (options[next]||input).focus();
  }
},true);

async function api(path, options = {}) {
  const current=new URLSearchParams(location.search);
  const legacyLink=current.has("category") || current.has("invite") || current.get("view")==="approvals" && current.has("approval");
  if (state.regional || current.has("region") || legacyLink) {
    const url = new URL(path, location.origin);
    const region = state.regional?.region || current.get("region") || (legacyLink?"xiamen":null);
    if (region && !url.searchParams.has("region")) url.searchParams.set("region", region);
    if (current.has("category")) url.searchParams.set("pickup", current.get("category"));
    if (url.pathname==="/api/session" && current.has("invite")) url.searchParams.set("invite",current.get("invite"));
    path = url.pathname + url.search;
  }
  const response = await fetch(path, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers || {}) },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(payload.message || payload.error || "操作失败"),
    {code:payload.error,stock:payload.stock,itemIds:payload.itemIds,requestIds:payload.requestIds});
  return payload;
}

function toast(message) {
  toastNode.textContent = message;
  toastNode.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => toastNode.classList.remove("show"), 2600);
}

async function init() {
  try {
    const session = await api("/api/session");
    state.session = session;
    state.regional = session.regional;
    if (!session.authenticated) return renderAuth();
    state.previewRole = session.user.source === "preview" ? session.user.role : null;
    const params = new URLSearchParams(location.search);
    if (params.has("invite")) {
      state.onboardingCode=params.get("invite");
      return await loadOnboardingClaim();
    }
    const category = params.get("category");
    if (canSwitchPortal() && category) {
      if (state.previewRole) state.previewRole = "employee";
      else state.employeeView = true;
    }
    const toolkitPage=!category && params.get("view")==="toolkit-proxy" && state.session.user.permissions?.includes("toolkit_proxy");
    if (toolkitPage) {
      state.employeeView=true;
      state.toolkitProxyPage=true;
    }
    await loadData();
    if (toolkitPage) {
      try { await loadToolkitProxy(); } catch(error) { state.toolkitProxyError=error.message; render(); }
      return;
    }
    if (category) await openClaimQr(category);
    else {
      const requestedView=params.get("view");
      if (requestedView==="approvals" && state.data.user.role==="admin") {
        state.view="approvals";
        const approval=params.get("approval");
        if (/^\d+$/.test(approval||"")) state.approvalFilters={id:approval,q:"#"+approval};
        render();
      }
      if (["onboarding","warehouse","qrcodes","claims","settings"].includes(requestedView) && canOpenAdminView(requestedView)) { state.view=requestedView; render(); }
      if (requestedView==="replenishment" && adminPermission("inventory")) {
        state.view="replenishment";
        const warehouseId=Number(params.get("warehouse"));
        if (state.data.warehouses?.some(row=>row.id===warehouseId)) state.replenishmentTarget=warehouseId;
        render();
      }
      if (requestedView==="inventory" && adminPermission("inventory")) {
        state.view="inventory";
        render();
        if (["new","count","full"].includes(params.get("import"))) inventoryImportModal(params.get("import"));
      }
      if (requestedView==="departments" && adminPermission("claims")) { state.view="departments"; render(); }
      await loadAdministrativeView();
      if (state.session.user.source==="dingtalk" && state.session.user.role==="admin") {
        void checkPendingApprovals(true);
        setInterval(checkPendingApprovals,10000);
      }
    }
  } catch (error) {
    renderFailure(error.message);
  }
}

async function openClaimQr(category,selection={}) {
  let result;
  try { result = await api("/api/claim-qrs?code=" + encodeURIComponent(category)); }
  catch (error) { if (!["QR_DISABLED","KIT_NOT_ELIGIBLE","KIT_ALREADY_CLAIMED","KIT_PENDING","KIT_REGION_MISMATCH","KIT_PROXY_ONLY"].includes(error.code)) throw error;
    openModal(`<div class="modal-header"><h2>${error.code==="QR_DISABLED" ? "二维码已停用" : "入职工具包"}</h2></div><p>${escapeHTML(error.message)}</p><div class="modal-footer"><button class="button button-primary" data-action="close-modal">关闭</button></div>`);
    return; }
  const {qr,balances,kitEligibility,requiredKitCount} = result;
  const warehouse={id:qr?.warehouse_id??1,locationId:qr?.location_id??null,locationName:qr?.location_name,qrCode:category,title:qr?.name,kitEligibility,requiredKitCount,stock:balances ? new Map(balances.map((row)=>[row.item_id,row.quantity])) : null};
  const target = qr?.target || category;
  if (selection.category==="welcome-kit") {
    if (category!=="welcome-kit" && target!=="welcome-kit") return toast("请扫描入职工具包的二维码");
  } else if (selection.category && !(selection.codes||[selection.category]).includes(target) && target!=="custom-items") {
    return toast("二维码与所选分类不一致，请重新扫码");
  }
  if (target==="custom-items") {
    const filter=category==="welcome-kit" || selection.repeat ? null : selection.codes||selection.category;
    return customQrModal(qr,warehouse,filter,selection.repeat);
  }
  if (target==="welcome-kit") return welcomeKitModal(warehouse,selection.repeat);
  return claimModal(target,warehouse,selection.repeat);
}

async function scanForClaim(selection={}) {
  const label=selection.category==="welcome-kit" ? "入职工具包" :
    state.data.categories.find(row=>row.code===selection.category)?.name || "领用";
  const showInstructions=()=>openModal(`<div class="modal-header"><h2>扫码后选择物品</h2></div>
    <p>请在手机钉钉打开「扫一扫」，扫描现场的${escapeHTML(label)}二维码。</p>
    <div class="modal-footer"><button class="button button-primary" data-action="close-modal">知道了</button></div>`);
  if (state.data.demoClaimPreview) {
    const code=selection.repeat?.[0]?.pickup_qr_code || selection.category || "office";
    return openClaimQr(code,selection);
  }
  const sdk=window.dd;
  const legacy=sdk?.biz?.util;
  if ((!sdk?.scan && !legacy?.scan) || !/DingTalk/i.test(navigator.userAgent) ||
      !/Android|iPhone|iPad|HarmonyOS/i.test(navigator.userAgent)) return showInstructions();
  if (state.scannerActive) return;
  state.scannerActive=true;
  let text;
  try {
    text=await new Promise((resolve,reject)=>{
      let resume;
      const finish=(callback,value)=>{
        clearTimeout(timeout);
        clearTimeout(resume);
        document.removeEventListener("visibilitychange",visibleAgain);
        callback(value);
      };
      const fail=()=>finish(reject,new Error("扫码已取消"));
      const success=({text,qrCode}={})=>(text||qrCode) ? finish(resolve,text||qrCode) : fail();
      const visibleAgain=()=>{
        clearTimeout(resume);
        if (!document.hidden) resume=setTimeout(fail,850);
      };
      const timeout=setTimeout(fail,45000);
      document.addEventListener("visibilitychange",visibleAgain);
      try {
        if (legacy?.scan) legacy.scan({type:"qrCode",onSuccess:success,onFail:fail});
        else sdk.scan({type:"qr",success,fail});
      } catch { fail(); }
    });
  } catch {
    return showInstructions();
  } finally {
    state.scannerActive=false;
  }
  let link;
  try { link=new URL(text); } catch { return toast("请扫描领物台的领用二维码"); }
  const code=link.searchParams.get("category");
  if (link.origin!==location.origin || link.pathname!=="/" || !code) return toast("请扫描领物台的领用二维码");
  if (state.regional && link.searchParams.has("region") && link.searchParams.get("region")!==state.regional.region) {
    location.assign(link.href);
    return;
  }
  return openClaimQr(code,selection);
}

async function loadData() {
  state.data = await api(state.employeeView ? "/api/bootstrap?scope=employee" : "/api/bootstrap");
  if (state.data.user.source === "preview" && state.previewRole) state.data.user.role = state.previewRole;
  const office=(state.data.warehouses||[]).find(row=>row.id===1);
  if (office && !state.inventoryLocation) state.inventoryLocation=String(office.id);
  render();
}

function render() {
  const canPreview = state.data?.user?.source === "preview";
  const role = (canPreview && state.previewRole) || state.data?.user?.role || "employee";
  if (role === "admin") renderAdmin(); else renderEmployee();
}

function canSwitchPortal() {
  return state.session?.user?.role==="admin";
}

function renderAuth() {
  app.className = "";
  const params=new URLSearchParams(location.search);
  const error = params.get("login_error") === "dingtalk";
  app.innerHTML = `<main class="auth-page"><section class="auth-card">
    <div class="auth-logo">${icon("logo", "icon-xl")}</div>
    <h1>${params.has("invite")?"领取入职工具包":"领物台"}</h1>
    <p>${params.has("invite")?"请使用收到通知的钉钉账号登录。":"企业行政物品领用与库存管理。"}</p>${error ? '<p role="alert">钉钉授权未完成，请使用企业账号重试。</p>' : ""}
    <button class="button button-blue" data-action="dingtalk-login">${icon("shield", "icon-sm")}钉钉安全登录</button>
    <div class="auth-note">${icon("shield", "icon-sm")}身份信息仅用于企业内部领用与审计</div>
  </section></main>`;
}

function renderFailure(message) {
  app.className = "";
  app.innerHTML = `<main class="auth-page"><section class="auth-card">
    <div class="auth-logo">${icon("alert", "icon-xl")}</div>
    <h1>暂时无法加载</h1><p>${escapeHTML(message)}</p>
    <button class="button button-primary" data-action="reload">${icon("refresh", "icon-sm")}重新加载</button>
  </section></main>`;
}

async function dingTalkLogin() {
  try {
    const config = await api("/api/config");
    const params = new URLSearchParams(location.search);
    const corpId = params.get("corpid") || params.get("corpId");
    const inDingTalk = /DingTalk/i.test(navigator.userAgent) && typeof window.dd?.requestAuthCode === "function";
    if (!inDingTalk || !corpId || corpId === "$CORPID$") {
      const query = new URLSearchParams();
      if (corpId && corpId !== "$CORPID$") query.set("corpid", corpId);
      if (params.has("category")) query.set("category", params.get("category"));
      if (params.has("invite")) query.set("invite", params.get("invite"));
      if (params.has("region")) query.set("region", params.get("region"));
      if (params.get("view")==="approvals") query.set("view","approvals");
      if (params.has("approval")) query.set("approval",params.get("approval"));
      location.assign("/api/auth/dingtalk/start?" + query);
      return;
    }
    if (!config.clientId) throw new Error("钉钉应用凭据尚未配置");
    const result = await new Promise((resolve, reject) => window.dd.requestAuthCode({ clientId: config.clientId, corpId, success: resolve, fail: reject }));
    await api("/api/auth/dingtalk", { method: "POST", body: JSON.stringify({ code: result.code || result.authCode }) });
    location.reload();
  } catch (error) { toast(error.message || "钉钉登录失败"); }
}

const viewPermission={dashboard:"inventory",inventory:"inventory",warehouse:"inventory",replenishment:"inventory",qrcodes:"inventory",
  onboarding:"inventory",claims:"claims",departments:"claims",accounting:"inventory",approvals:"review",settings:"settings"};

function adminPermission(scope) {
  return state.data?.user?.source==="preview" || Boolean(state.data?.user?.permissions?.includes(scope));
}

function canOpenAdminView(view) {
  if (view==="claims" && adminPermission("claim_supplement")) return true;
  return adminPermission(viewPermission[view]);
}

async function loadAdministrativeView() {
  if (state.data?.user?.role!=="admin") return;
  if (state.view==="warehouse") await loadWarehouseData();
  if (state.view==="qrcodes") { state.claimQrs=(await api("/api/claim-qrs")).rows; render(); }
  if (state.view==="approvals") await loadDesktopApprovals();
  if (state.view==="settings") await loadMemberAccess();
  if (state.view==="onboarding") await loadOnboardingInvites();
  if (state.view==="claims" && adminPermission("claims") && !state.claimReport) { state.claimFilters||=recentClaimFilters(); await loadClaims(); }
  if (state.view==="accounting") await loadStockAccounting();
  if (state.view==="departments" && !state.monthlyRows) await loadMonthlyReport();
  if (state.view==="replenishment") await loadReplenishmentData();
}

function regionalControls() {
  const region = state.regional;
  if (!region) return "";
  const selector = region.choices.length>1 && (!state.employeeView || state.toolkitProxyPage)
    ? `<select class="select" id="active-region" aria-label="当前地区">${region.choices.map(choice=>
      `<option value="${escapeHTML(choice.id)}" ${choice.id===region.region?"selected":""}>${escapeHTML(choice.name)}</option>`).join("")}</select>`
    : `<span class="connection-chip">${escapeHTML(region.name)}</span>`;
  return `<div class="regional-controls">${selector}${region.owner && !state.employeeView?'<a href="/__regional/overview">公司概览</a>':""}
    ${region.demo!==false && state.session.user.permissions?.includes("review") && !state.employeeView?`<a href="/__regional/inbox?region=${escapeHTML(region.region)}">模拟审批通知</a>`:""}
    ${region.visitor?`<a href="/?region=${escapeHTML(region.home)}">返回所属地区</a>`:""}
    ${region.demo!==false?'<a href="/__regional/sign-in">切换演示身份</a>':""}</div>`;
}

document.addEventListener("change",event=>{
  if (event.target.id==="personal-claim-region") {
    state.personalClaimRegion=event.target.value;
    const update=state.employeeRequestStatus==="completed"
      ? employeeHistoryModal()
      : desktopRequestHistory(1,state.employeeRequestStatus);
    void update.catch(error=>toast(error.message));
    return;
  }
  if (event.target.id!=="active-region" || !state.regional) return;
  const params=new URLSearchParams({region:event.target.value,view:state.toolkitProxyPage?"toolkit-proxy":state.view});
  const current=new URLSearchParams(location.search);
  const corp=current.get("corpid")||current.get("corpId");
  if (corp) params.set("corpid",corp);
  location.assign("/?"+params);
});

function renderAdmin() {
  const user = state.data.user;
  const allowed=navItems.filter(([id])=>id==="approvals" || canOpenAdminView(id));
  const current=allowed.find(item=>item[0]===state.view)||allowed[0];
  if (!current) return renderEmployee();
  state.view=current[0];
  app.className = "shell";
  app.innerHTML = `<aside class="sidebar" id="sidebar">
    <div class="brand"><div class="brand-mark">${icon("logo")}</div><div class="brand-name">领物台</div></div>
    <nav class="nav-list" aria-label="后台导航">${allowed.map(([id, glyph, label]) => `<button class="nav-button ${id === state.view ? "active" : ""}" data-nav="${id}" ${id===state.view?'aria-current="page"':""}>${icon(glyph)}<span class="nav-text">${label}</span>${id==="approvals"?`<span id="approval-nav-count" class="nav-badge" ${state.pendingApprovalCount?"":"hidden"}>${state.pendingApprovalCount||""}</span>`:""}${id === "replenishment" && state.data.replenishments.length ? `<span class="nav-badge">${state.data.replenishments.length}</span>` : ""}</button>`).join("")}</nav>
    <div class="sidebar-footer">
      ${canSwitchPortal() ? `<button class="nav-button" data-action="switch-role">${icon("users")}<span class="nav-text">切换到员工端</span></button>` : ""}
      <div class="profile"><div class="avatar">${avatarContent(user)}</div><div><div class="profile-name">${escapeHTML(user.name)}</div><div class="profile-meta">${escapeHTML(user.department || "管理员")}</div></div></div>
    </div>
  </aside>
  <button class="sidebar-scrim" data-action="toggle-menu" aria-label="关闭后台导航"></button>
  <section class="workspace">
    <header class="topbar"><div class="topbar-left"><button class="mobile-menu" data-action="toggle-menu" aria-label="打开后台导航" aria-controls="sidebar" aria-expanded="false">${icon("menu")}</button><div class="page-title-mini">${current[2]}</div></div><div class="topbar-right"><div class="connection-chip"><span class="connection-dot"></span>${state.data.referenceOnly ? "原表数据预览" : user.source === "preview" ? "演示数据" : "钉钉身份已连接"}</div><div class="avatar">${avatarContent(user)}</div></div></header>
    <main class="content">${regionalControls()}${renderAdminView()}</main>
  </section>`;
  if (state.view === "qrcodes") queueMicrotask(renderQrCanvases);
  if (state.view==="replenishment") syncReplenishmentSelection();
  syncLocationSelection();
}

function avatarContent(user) {
  if (user.avatar) return `<img src="${escapeHTML(user.avatar)}" alt="">`;
  return escapeHTML((user.name || "管").slice(0, 1));
}

function renderAdminView() {
  if (state.view==="onboarding") return renderOnboardingInvites();
  if (state.view==="settings") return renderMemberAccess();
  if (state.view==="approvals") return renderDesktopApprovals();
  if (state.view === "claims") return renderClaims();
  if (state.view === "inventory") return renderInventory();
  if (state.view === "warehouse") return renderWarehouse();
  if (state.view === "replenishment") return renderReplenishment();
  if (state.view === "qrcodes") return renderQrCodes();
  if (state.view === "departments") return renderDepartments();
  if (state.view === "accounting") return renderStockAccounting();
  return renderDashboard();
}

async function loadOnboardingInvites() {
  const request=state.onboardingRequest={};
  const params=new URLSearchParams({q:state.onboardingQuery||""});
  const [result,kit]=await Promise.all([api("/api/onboarding-invites?"+params),
    state.regional ? api("/api/onboarding-kit") : null]);
  if (state.onboardingRequest!==request) return;
  state.onboardingInvites=result;
  state.regionalToolkit=kit;
  const selectable=new Set(onboardingCandidates().map(row=>row.user_id));
  state.onboardingSelection=new Set([...(state.onboardingSelection||[])].filter(id=>selectable.has(id)));
  if (state.view==="onboarding") render();
}

async function loadToolkitProxy() {
  state.toolkitProxy=await api("/api/toolkit-proxy?"+new URLSearchParams(state.toolkitProxyFilters||{}));
  state.toolkitProxyError=null;
  if (state.toolkitProxyPage) render();
}

function renderToolkitProxy() {
  if (!adminPermission("toolkit_proxy")) return '<p class="muted">入职工具包由获授权的人事人员统一代领。</p>';
  const data=state.toolkitProxy;
  if (state.toolkitProxyError) return `<p role="alert">${escapeHTML(state.toolkitProxyError)}</p>`;
  if (!data) return '<p role="status">正在加载新人名单…</p>';
  const filters=state.toolkitProxyFilters||{};
  const statuses={ready:"待申领",pending:"已有申请待确认",received:"已领取",missing_department:"缺少部门资料"};
  const canSelect=data.configured && data.hasReviewer && data.available>0;
  const selectable=canSelect?data.rows.filter(row=>row.status==="ready").length:0;
  return `<section class="panel toolkit-panel"><h2>人事统一代领</h2>
    <p class="muted">${escapeHTML(data.warehouse||"待配置领取位置")} · 可发放 ${data.available} 份 · 默认展示最近 30 天入职的员工</p>
    <form class="filters" id="toolkit-proxy-filter">
      <label>入职开始<input class="input" type="date" name="from" value="${escapeHTML(filters.from||"")}"></label>
      <label>入职结束<input class="input" type="date" name="to" value="${escapeHTML(filters.to||"")}"></label>
      <label>搜索<input class="input" type="search" name="q" placeholder="姓名或部门" value="${escapeHTML(filters.q||"")}"></label>
      <button class="button button-secondary">查询</button>
    </form>
    <div class="inline-actions"><label><input type="checkbox" id="toolkit-proxy-all" ${selectable?"":"disabled"}> 全选可申领（每批最多 20 人）</label>
    <button class="button button-primary" data-action="toolkit-proxy-preview" disabled>统一申领</button>
    <span id="toolkit-proxy-count" class="muted" role="status">可选 ${selectable} 人 · 已选 0 人</span></div>
    ${!canSelect?`<p class="muted">${!data.configured?"本地区尚未启用工具包配置。":!data.hasReviewer?"本地区尚未配置接收审批通知的人员。":"本地区可发放库存不足一份。"}</p>`:""}
    ${data.limited?'<p class="muted">最多显示 100 人，请缩小搜索范围。</p>':""}
    ${data.rows.length?`<div class="onboarding-people">${data.rows.map(row=>`<article class="onboarding-person">
      <label><input type="checkbox" data-toolkit-recipient value="${escapeHTML(row.user_id)}" ${canSelect&&row.status==="ready"?"":"disabled"}>
        <strong>${escapeHTML(row.name)}</strong> · ${escapeHTML(row.department||"未同步部门")} · ${localDate(new Date(row.hired_at))}</label>
      <span class="badge badge-neutral">${statuses[row.status]||"待核实"}</span></article>`).join("")}</div>`:'<p class="muted">该范围内暂无新人</p>'}
  </section><section class="panel toolkit-panel"><h2>我的代领记录</h2>
    ${data.history.length?data.history.map(row=>`<details class="toolkit-order"><summary><strong>申请 #${row.id} · ${row.count} 人</strong>
      <span>${formatTime(row.created_at)} · ${{pending:"待确认",approved:"已确认",rejected:"已驳回"}[row.status]}</span></summary>
      <p>领取人 · ${escapeHTML(row.recipients)}</p>${row.review_note?`<p>处理说明 · ${escapeHTML(row.review_note)}</p>`:""}</details>`).join(""):'<p class="muted">暂无代领记录</p>'}</section>`;
}

function updateToolkitProxySelection(selectAll=false) {
  const all=app.querySelector("#toolkit-proxy-all");
  const boxes=[...app.querySelectorAll("[data-toolkit-recipient]:enabled")];
  const limit=Math.min(20,state.toolkitProxy.available);
  if (selectAll) boxes.forEach((box,index)=>{box.checked=all.checked&&index<limit;});
  const checked=boxes.filter(box=>box.checked).length;
  all.checked=checked>0&&checked===Math.min(boxes.length,limit);
  all.indeterminate=checked>0&&!all.checked;
  app.querySelector("#toolkit-proxy-count").textContent=`可选 ${boxes.length} 人 · 已选 ${checked} 人`;
  app.querySelector('[data-action="toolkit-proxy-preview"]').disabled=!checked||checked>limit;
}

function onboardingCandidates() {
  const panel=state.onboardingInvites;
  if (state.regionalToolkit?.autoPush) return [];
  return panel?.configured ? panel.rows.filter(row=>row.pushable ?? (!row.status || row.status==="failed")) : [];
}

function toolkitTabs() {
  const proxyOnly=state.regionalToolkit?.proxyOnly;
  const tab=state.toolkitTab==="history"?"history":proxyOnly?"config":state.toolkitTab||"push";
  const tabs=[["config","工具包配置"],...(proxyOnly?[]:[["push","新人推送"]]),["history","领取记录"]];
  return `<nav class="toolkit-tabs" aria-label="入职工具包">${tabs.map(([key,label])=>
    `<button class="button ${key===tab?"button-primary":"button-secondary"} button-small" aria-pressed="${key===tab}" data-action="toolkit-tab" data-tab="${key}">${label}</button>`).join("")}</nav>`;
}

function renderToolkitPanel(kit) {
  const tab=state.toolkitTab||"push";
  if (tab==="history") {
    const statuses={pending:"待确认",approved:"已领取",rejected:"已撤回或拒绝"};
    return `<section class="panel toolkit-panel"><h2>领取记录</h2><p class="muted">本地区最近 100 笔工具包申请</p>
      ${kit.history.length ? kit.history.map(row=>`<details class="toolkit-order"><summary><strong>${escapeHTML(row.user_name)}</strong>
      <span>${escapeHTML(row.created_at.slice(0,10))} · ${escapeHTML(statuses[row.status]||row.status)}</span></summary>
      <ul>${row.lines.map(line=>`<li>${escapeHTML(line.name||"历史物品")} · ${line.quantity} ${escapeHTML(line.unit||"")}</li>`).join("")}</ul></details>`).join("") : '<p class="muted">暂无工具包申请</p>'}</section>`;
  }
  return `<section class="panel toolkit-panel"><div class="overview-header"><div><h2>${escapeHTML(kit.qr?.name||"入职工具包")}</h2>
    <p class="muted">${escapeHTML([kit.warehouse?.name,kit.warehouse?.address].filter(Boolean).join(" · "))}</p></div>
    <div class="toolkit-actions"><button class="button button-primary button-small" data-action="toolkit-edit">编辑配置</button>
    ${state.regional.owner && state.regional.choices.length>1 ? '<button class="button button-secondary button-small" data-action="toolkit-copy">复制其他地区</button>' : ""}</div></div>
    <p class="toolkit-summary"><span class="badge ${kit.configured?"badge-success":"badge-warning"}">${kit.configured?"已启用":"未启用"}</span>
    <strong>可发放 ${kit.available} 份</strong> ${kit.hasReviewer?"":'<span class="muted">待设置本地审批人</span>'}</p>
    <div class="table-wrap"><table><thead><tr><th>物品</th><th>每份数量</th><th>可用库存</th></tr></thead><tbody>
    ${kit.items.map(line=>`<tr><td>${escapeHTML(line.name||"历史物品")}</td><td>${line.quantity} ${escapeHTML(line.unit||"")}</td>
      <td>${line.available} ${escapeHTML(line.unit||"")} ${line.available<line.quantity?'<span class="badge badge-warning">不足一份</span>':""}</td></tr>`).join("")}</tbody></table></div>
    ${!kit.available && kit.warehouse ? `<p><a href="/?region=${escapeHTML(state.regional.region)}&amp;view=replenishment&amp;warehouse=${kit.warehouse.id}">查看调拨或补货</a></p>` : ""}</section>`;
}

function updateOnboardingSelection() {
  const controls=app.querySelector(".onboarding-batch");
  if (!controls) return;
  const selected=state.onboardingSelection;
  const all=controls.querySelector("#onboarding-select-all");
  const members=[...app.querySelectorAll("[data-onboarding-select]")];
  for (const box of members) box.checked=selected.has(box.value);
  all.checked=members.length>0 && members.slice(0,20).every(box=>box.checked);
  all.indeterminate=selected.size>0 && !all.checked;
  controls.querySelector("[data-onboarding-count]").textContent=`已选 ${selected.size} 人`;
  controls.querySelector('[data-action="open-onboarding-batch"]').disabled=!selected.size || selected.size>20;
}

function renderOnboardingInvites() {
  const panel=state.onboardingInvites;
  const kit=state.regionalToolkit;
  if (kit?.proxyOnly) {
    return `<div class="overview"><h1>入职工具包</h1>${toolkitTabs()}${renderToolkitPanel(kit)}</div>`;
  }
  if (!panel) return '<h1>入职工具包推送</h1><p role="status">正在加载新人名单…</p>';
  const labels={sent:panel.simulation?"已模拟推送":"钉钉已受理",pending:"待确认",claimed:"已领取",sending:"发送中",failed:"待重试"};
  const todoLabels={created:"待办已创建",pending:"待办同步中",retrying:"待办重试中",completed:"待办已关闭"};
  const selected=state.onboardingSelection||new Set();
  const available=new Set(onboardingCandidates().map(row=>row.user_id));
  const status=state.onboardingStatus||(kit?.autoPush?"all":"ready");
  const shown=panel.rows.filter(row=>status==="all" || (status==="ready"?(kit?.autoPush ? row.pushable : available.has(row.user_id)):status==="unknown"?row.office && !row.office.region:row.status===status));
  const hireDate=new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"});
  const header=`<header class="overview-header"><div><h1>入职工具包</h1><p class="muted">${kit?escapeHTML(state.regional.name):"向入职 7 天内的新人发送申领链接"}</p></div></header>`;
  if (kit && (state.toolkitTab||"push")!=="push") return `<div class="overview">${header}${toolkitTabs()}${renderToolkitPanel(kit)}</div>`;
  return `<div class="overview">${header}${kit?toolkitTabs():""}
    ${panel.simulation?`<p class="onboarding-preview-note">本地演示 · 模拟钉钉私信${kit?"和待办":""}</p>`:""}
    ${kit?`<section class="panel toolkit-panel"><div class="overview-header"><div>
      <h2>自动推送</h2><p class="muted">按办公地址匹配地区，向入职 7 天内符合条件的新人发送私信和待办。</p></div>
      <button class="button ${kit.autoPush?"button-primary":"button-secondary"} button-small" type="button"
        role="switch" aria-label="自动推送" aria-checked="${kit.autoPush}" data-action="toolkit-auto-push">${kit.autoPush?"已开启":"已关闭"}</button>
    </div></section>`:""}
    ${panel.configured?(panel.pushReady?"":'<p role="status">工具包暂不可推送，请检查库存和审批人。</p>'): `<p role="status">请先在「${kit?"工具包配置":"领用二维码"}」启用入职工具包。</p>`}
    <section class="panel onboarding-admin"><form id="onboarding-search" class="onboarding-toolbar">
      <label><span>搜索新人</span><input class="input" type="search" name="q" value="${escapeHTML(state.onboardingQuery||"")}" placeholder="姓名、部门或钉钉 UserID"></label>
      <button class="button button-secondary" type="submit">搜索</button>
      <label>状态<select class="input" id="onboarding-status">${[["ready",kit?.autoPush?"等待自动推送":"可推送"],["all","全部状态"],...(kit && state.regional.owner ? [["unknown","地址待确认"]] : []),["sent","已推送"],...(!kit?[["pending","待确认"],["claimed","已领取"]]:[])].map(([key,label])=>`<option value="${key}" ${key===status?"selected":""}>${label}</option>`).join("")}</select></label>
      ${kit?'<button class="button button-secondary" type="button" data-action="refresh-onboarding">刷新状态</button>':""}
    </form>
    ${kit?'<p class="muted">按钉钉办公地址匹配地区。地址待确认的新人可以现场扫码。</p>':""}
    ${available.size && ["ready","all"].includes(status)?`<div class="onboarding-batch">
      <label><input id="onboarding-select-all" type="checkbox" ${[...available].slice(0,20).every(id=>selected.has(id))?"checked":""}>
        ${available.size>20?"选中前 20 位":"全选当前可推送人员"}</label>
      <div class="onboarding-batch-actions"><span class="muted" data-onboarding-count aria-live="polite">已选 ${selected.size} 人</span>
        <button class="button button-primary button-small" data-action="open-onboarding-batch" ${!selected.size||selected.size>20?"disabled":""}>批量推送</button></div>
      ${available.size>20?'<small class="muted onboarding-batch-limit">每批最多 20 人</small>':""}
    </div>`:""}
    ${shown.length?`<div class="onboarding-people">${shown.map(row=>`<article class="onboarding-person"><div class="onboarding-person-info">
      ${available.has(row.user_id)?`<label class="onboarding-select-person"><input type="checkbox" data-onboarding-select value="${escapeHTML(row.user_id)}" ${selected.has(row.user_id)?"checked":""}><strong>${escapeHTML(row.name)}</strong></label>`:`<strong>${escapeHTML(row.name)}</strong>`}<small>${escapeHTML([row.department,hireDate.format(row.hired_at)].filter(Boolean).join(" · "))}</small>
      ${row.office? `<small>${escapeHTML(row.office.region ? [row.office.name,row.office.source==="manual"?"手动指定":"办公地址识别",row.office.address].filter(Boolean).join(" · ") : "办公地址待确认")}</small>` : ""}
    </div><div class="onboarding-person-actions">
      <span class="badge ${["claimed","sent"].includes(row.status)?"badge-success":["failed","pending"].includes(row.status)?"badge-warning":"badge-neutral"}">${labels[row.status]||(row.office && !row.office.region?"地址待确认":kit?.autoPush?"等待自动推送":"待推送")}</span>
      ${row.todo_status? `<span class="muted">${panel.simulation?"模拟":""}${todoLabels[row.todo_status]}</span>`:""}
      ${row.previewUrl && row.status!=="claimed"?`<a class="button button-secondary button-small" href="${escapeHTML(kit?"/__regional/sign-in?next="+encodeURIComponent(row.previewUrl):row.previewUrl)}" target="_blank" rel="noopener">打开模拟私信链接</a>`:""}
      ${available.has(row.user_id)?`<button class="button button-primary button-small" data-action="push-onboarding" data-id="${escapeHTML(row.user_id)}" aria-label="${row.status==="failed"?"重试推送":"推送给"}${escapeHTML(row.name)}">${row.status==="failed"?"重试推送":"一键推送"}</button>`:""}
      ${row.office && state.regional.owner && !["claimed","pending"].includes(row.status)?`<button class="button button-secondary button-small" data-action="toolkit-assign" data-id="${escapeHTML(row.user_id)}">指定地区</button>`:""}
    </div></article>`).join("")}</div>`:empty("gift","未找到符合条件的新人","可核对姓名，或在管理员设置中同步钉钉通讯录。")}
    ${panel.limited?'<p class="muted">显示前 100 位新人，输入姓名可缩小范围。</p>':""}</section></div>`;
}

async function loadOnboardingClaim() {
  try {
    state.onboardingClaim=await api("/api/onboarding-claim?code="+encodeURIComponent(state.onboardingCode));
    renderOnboardingClaim();
  } catch (error) {
    state.onboardingClaim=null;
    renderOnboardingClaim(error.message);
  }
}

function renderOnboardingClaim(error="") {
  const plan=state.onboardingClaim;
  const claimed=plan?.claimed;
  const pending=plan?.pending;
  app.className="";
  app.innerHTML=`<main class="onboarding-claim-page"><section class="onboarding-claim-card" aria-labelledby="onboarding-claim-title">
    <header class="onboarding-claim-hero"><div class="onboarding-gift">${icon(claimed?"clipboard":"gift","icon-xl")}</div>
      <h1 id="onboarding-claim-title">${escapeHTML(claimed?"领取成功":pending?"申请已提交":plan?.title||"领取入职工具包")}</h1>
      <p>${claimed?"你的入职物资已确认出库。":pending?`申请 #${plan.id}，等待管理员确认。`:plan?"行政为你准备了 1 份入职物资，提交后由管理员确认。":"请使用收到通知的钉钉账号打开领取链接。"}</p></header>
    <div class="onboarding-claim-body">
    ${error?`<p role="alert">${escapeHTML(error)}</p>`:""}
    ${plan?.items?`<section class="onboarding-kit-detail" aria-label="入职工具包明细"><h2>入职工具包明细</h2><ul class="onboarding-kit-items">${plan.items.map(item=>`<li><span>${escapeHTML(item.name)}</span><strong>${item.quantity??1} ${escapeHTML(item.unit)}</strong></li>`).join("")}</ul></section>
      <div class="onboarding-claim-location">${icon("boxes","icon-sm")}<div><small>领取地点</small><strong>${escapeHTML([plan.warehouse.name,plan.location].filter(Boolean).join(" / "))}</strong>${plan.warehouse.address?`<small>${escapeHTML(plan.warehouse.address)}</small>`:""}</div></div>
      ${plan.available?'<button class="button button-primary" data-action="redeem-onboarding">提交申领</button>':'<p role="status">当前库存不足，请联系行政补货后再领取。</p><button class="button button-secondary" data-action="reload-onboarding-claim">刷新库存</button>'}`:
      `${pending?'<button class="button button-primary" data-action="reload-onboarding-claim">刷新申请状态</button>':""}<a class="button button-secondary" href="/">返回领物台</a>`}
    </div></section></main>`;
}

function hero(title, description, actions = "") {
  return `<header class="hero"><div><h1>${title}</h1><p>${description}</p></div><div class="hero-actions">${actions}</div></header>`;
}

function renderDashboard() {
  const {inventory,replenishments,claims}=state.data;
  const active=inventory.filter(item=>Number(item.active??1)===1);
  const balances=inventoryBalancesByItem();
  const count=filter=>active.filter(item=>matchesInventoryStatus(item,inventoryBalances(item,balances),filter)).length;
  const metric=(label,value,view,filter="",warehouse="")=>`<button class="overview-metric" data-nav="${view}" data-stock-filter="${filter}" data-replenishment-target="${warehouse}"><span>${label}</span><strong>${value}</strong></button>`;
  return `<div class="overview">
    <header class="overview-header"><h1>工作台</h1></header>
    <div class="overview-metrics">
      ${metric("待调拨",state.data.transferSuggestions?.length||0,"replenishment","",1)}
      ${metric("仓库缺货",count("warehouse-empty"),"inventory","warehouse-empty")}
      ${metric("待盘点",count("uncounted"),"inventory","uncounted")}
      ${metric("负库存",count("negative"),"inventory","negative")}
      ${metric("待入库",replenishments.length,"replenishment")}
    </div>
    ${renderTransferSuggestions()}
    ${adminPermission("claims")?`<section class="panel overview-panel">
      <div class="panel-header"><h2>最近领用</h2><button class="button button-secondary button-small" data-nav="claims">查看记录</button></div>
      ${claimsTable(claims.slice(0,5),true)}
    </section>`:""}
  </div>`;
}

function renderTransferSuggestions() {
  const suggestions=state.data.transferSuggestions || [];
  if (!suggestions.length) return "";
  const items=new Map(state.data.inventory.map((item)=>[item.id,item]));
  const warehouses=new Map(state.data.warehouses.map((warehouse)=>[warehouse.id,warehouse]));
  const main=warehouses.get(1);
  if (!main) return "";
  const visible=state.showTransferSuggestions ? suggestions : suggestions.slice(0,5);
  return `<section class="panel overview-panel"><div class="panel-header"><div><h2>办公室缺货 · 可从仓库调取 <small>${suggestions.length} 项</small></h2><p class="panel-subtitle">${escapeHTML(main.name)}暂无可用库存，以下物品可从仓库调入。</p></div></div>
    <div class="table-wrap"><table><thead><tr><th>物品</th><th>建议调出仓</th><th>调出仓现有</th><th>操作</th></tr></thead><tbody>${visible.map((row)=>{
      const item=items.get(row.item_id);
      const source=warehouses.get(row.warehouse_id);
      if (!item || !source) return "";
      return `<tr><td>${escapeHTML(item.name)}</td><td>${escapeHTML(source.name)}</td><td>${row.quantity} ${escapeHTML(item.unit)}</td><td><button class="button button-secondary button-small" data-action="warehouse-transfer" data-id="${item.id}" data-source="${source.id}" data-destination="${main.id}">去调拨</button></td></tr>`;
    }).join("")}</tbody></table></div>${suggestions.length>5?`<button class="button button-ghost button-small" data-action="toggle-transfer-suggestions">${state.showTransferSuggestions?"收起":"查看全部调拨建议"}</button>`:""}</section>`;
}

function matchesStockFilter(item, filter) {
  const stock = Number(item.stock);
  const belowSafety = stock < Number(item.safety_stock);
  const active=Number(item.active??1)===1;
  if (filter==="all") return true;
  if (filter==="inactive") return !active;
  if (!active) return false;
  if (!filter) return true;
  if (filter === "negative") return stock < 0;
  if (filter === "empty") return stock === 0;
  if (filter === "low") return stock > 0 && belowSafety;
  return stock <= 0 || belowSafety;
}

function claimsTable(rows, compact = false) {
  if (!rows.length) return empty("clipboard", "暂无领用记录", "员工提交后将在这里显示");
  return `<div class="table-wrap"><table><thead><tr>${compact ? "" : '<th><input type="checkbox" id="claim-select-all" aria-label="全选本页领用单"></th>'}<th>单号</th><th>申请人</th><th>部门</th><th>出库仓库 / 地址</th><th>物品</th><th>数量</th><th>时间</th><th>状态</th>${compact ? "" : "<th>操作</th>"}</tr></thead><tbody>${rows.map((row) => `<tr>${compact ? "" : `<td><input type="checkbox" data-claim-select="${row.id}" aria-label="选择单据 ${row.id}"></td>`}<td>#${row.id}</td><td><strong>${escapeHTML(row.user_name)}</strong></td><td>${escapeHTML(row.department_name || "—")}</td><td>${escapeHTML([row.warehouse_name,row.warehouse_address].filter(Boolean).join(" · ") || "未登记")}</td><td><div class="item-cell"><span class="item-glyph ${row.category_name === "礼品" ? "gift" : "office"}">${icon(row.category_name === "礼品" ? "gift" : "office", "icon-sm")}</span><span>${escapeHTML(row.item_name)}<small class="muted" style="display:block;margin-top:3px">${escapeHTML(row.subcategory_name)}${row.note ? " · " + escapeHTML(row.note) : ""}</small></span></div></td><td>${row.quantity} ${escapeHTML(row.unit)}</td><td class="muted">${formatTime(row.created_at)}</td><td><span class="badge badge-success"><span class="dot"></span>已领取</span></td>${compact ? "" : `<td><button class="icon-button" data-action="edit-claim" data-id="${row.id}" aria-label="修改数量">${icon("edit", "icon-sm")}</button><button class="button button-ghost button-small action-danger" data-action="delete-claim" data-id="${row.id}" aria-label="删除领用记录 ${row.id}">删除</button></td>`}</tr>`).join("")}</tbody></table></div>`;
}

function localDate(date = new Date()) {
  return date.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
}

function recentClaimFilters() {
  return { from: localDate(new Date(Date.now() - 6 * 86400000)), to: localDate() };
}

async function loadClaims() {
  const request = state.claimQuery = {};
  const params = new URLSearchParams({ ...state.claimFilters, grouped:"1",page: state.claimPage || 1 });
  const report = await api("/api/claims?" + params);
  if (state.claimQuery !== request) return;
  state.claimReport = report;
  state.claimPage=report.page??state.claimPage;
  state.selectedClaims = new Set();
  if (state.view === "claims") render();
}

function adminClaimGroups(rows) {
  if (!rows.length) return empty("clipboard","暂无领用记录","");
  return `<div class="claim-orders"><label class="claim-select-page"><input type="checkbox" id="claim-select-all"> 选择本页明细</label>
    ${groupEmployeeClaims(rows).map(group=>{
      const first=group.reduce((oldest,row)=>row.id<oldest.id?row:oldest);
      const pickup=[first.warehouse_name,first.warehouse_address].filter(Boolean).join(" · ");
      return `<details class="claim-order-admin"><summary><strong>#${first.id} · ${escapeHTML(first.user_name||"未登记")}</strong>
        <span>${escapeHTML(first.department_name||"未分配部门")}</span><span>${formatTime(first.created_at)} · ${group.length} 项${first.supplement_key?" · 管理员补录":""}</span>
        ${pickup?`<small>${escapeHTML(pickup)}</small>`:""}</summary>
        <ul>${group.map(row=>`<li><label>${row.supplement_key?"":`<input type="checkbox" data-claim-select="${row.id}"> `}${escapeHTML(row.item_name)}</label>
          <span>${row.quantity} ${escapeHTML(row.unit)}</span>${row.supplement_key?"":`<button class="button button-ghost button-small" data-action="edit-claim" data-id="${row.id}">修改数量</button>
          <button class="button button-ghost button-small action-danger" data-action="delete-claim" data-id="${row.id}">删除明细</button>`}
          ${row.note?`<small class="muted">${escapeHTML(row.note)}</small>`:""}</li>`).join("")}</ul>
        ${first.supplement_key?`<p class="muted">${first.supplement_deducted?"已扣库存":"仅登记"} · ${escapeHTML(first.supplement_actor)} · ${escapeHTML(first.supplement_reason)}</p>`:""}
        ${first.supplement_key&&adminPermission("claim_supplement")?`<button class="button button-ghost action-danger" data-action="reverse-supplement" data-id="${escapeHTML(first.supplement_key)}">撤销整单补录</button>`:""}</details>`;
    }).join("")}</div>`;
}

function renderClaims() {
  const supplement=adminPermission("claim_supplement")?'<button class="button button-primary" data-action="new-supplement">＋ 补录领用</button>':"";
  if (!adminPermission("claims")) return hero("领用记录","补录已实际领取的物品。",supplement);
  const filters = state.claimFilters || recentClaimFilters();
  const report = state.claimReport;
  const page = state.claimPage || 1;
  const pages = Math.max(1, Math.ceil((report?.total || 0) / (report?.size || 25)));
  const departments = new Map();
  const departmentKey = (row) => row.department_id ? "id:" + row.department_id : "name:" + (row.department_name || "未分配部门");
  for (const row of [...(state.data.departments || []), ...state.data.claims]) departments.set(departmentKey(row), row.department_name || "未分配部门");
  const selectedDepartment = filters.department_id ? "id:" + filters.department_id : filters.department ? "name:" + filters.department : "";
  if (selectedDepartment && !departments.has(selectedDepartment)) departments.set(selectedDepartment,filters.department || filters.department_id);
  return `<div class="overview"><header class="overview-header claims-page-header"><h1>领用记录</h1><div class="claims-header-actions">${supplement}<button class="button button-secondary" data-action="legacy-claim-map">历史记录归属</button></div></header>
    <form id="claim-filters" class="filters report-filters">
      <label>开始日期<input class="select" type="date" name="from" value="${escapeHTML(filters.from || "")}"></label>
      <label>结束日期<input class="select" type="date" name="to" value="${escapeHTML(filters.to || "")}"></label>
      <label>部门<select class="select" name="departmentKey"><option value="">全部部门</option>${[...departments].map(([key,name]) => `<option value="${escapeHTML(key)}" ${key === selectedDepartment ? "selected" : ""}>${escapeHTML(name)}${key.startsWith("id:") && [...departments.values()].filter((value) => value === name).length > 1 ? " · " + escapeHTML(key.slice(3)) : ""}</option>`).join("")}</select></label>
      <label>领用搜索<input class="select" type="search" name="q" value="${escapeHTML(filters.q || "")}" placeholder="单号、姓名、物品、SKU 或仓库"></label>
      ${filters.category ? `<button type="button" class="button button-ghost" data-action="clear-claim-category">${escapeHTML(state.data.categories.find((row) => row.code === filters.category)?.name || filters.category)} · 清除分类</button>` : ""}<button class="button button-primary">查询</button>
      <button type="button" class="button button-secondary" data-action="export-claims" ${report?.total ? "" : "disabled"}>导出查询结果</button>
    </form>
    ${filters.item ? `<div>物品：${escapeHTML(state.data.inventory.find((item) => item.id === Number(filters.item))?.name || "")} <button class="button button-ghost" data-action="clear-claim-item">清除物品筛选</button></div>` : ""}
    <section class="panel overview-panel"><div class="panel-header"><h2>查询结果 <small>${report ? `共 ${report.total} 单` : "加载中"}</small></h2><details class="maintenance-menu"><summary>批量维护</summary><div class="inline-actions"><button class="button button-secondary" data-action="claim-address-edit" disabled>批量修改地址</button><button class="button button-secondary action-danger" data-action="claim-bulk-delete" disabled>批量删除</button></div></details></div>
      ${report ? adminClaimGroups(report.rows) : ""}
      ${pages > 1 ? `<div class="report-pages"><button class="button button-secondary" data-action="claim-page" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>上一页</button><span>${page} / ${pages}</span><button class="button button-secondary" data-action="claim-page" data-page="${page + 1}" ${page >= pages ? "disabled" : ""}>下一页</button></div>` : ""}
    </section></div>`;
}

async function legacyClaimMap(q="",member="") {
  const {rows,members}=await api("/api/legacy-claim-owners?"+new URLSearchParams({q,member}));
  openModal(`<div class="modal-header"><h2>历史记录归属</h2></div>
    <form id="legacy-claim-search" class="filters">
      <label>历史姓名、部门或单号<input class="input" name="q" value="${escapeHTML(q)}"></label>
      <label>钉钉姓名或 UserID<input class="input" name="member" value="${escapeHTML(member)}"></label>
      <button class="button button-secondary" type="submit">搜索</button>
    </form>
    ${rows.length?`<div class="table-wrap"><table><thead><tr><th>选择</th><th>原申请人 / 部门</th><th>物品 / 日期</th><th>已归属</th></tr></thead>
      <tbody>${rows.map(row=>`<tr><td><input type="checkbox" data-legacy-id value="${row.id}" aria-label="选择历史单据 ${row.id}"></td>
      <td>#${row.id} · ${escapeHTML(row.user_name)}<small>${escapeHTML(row.department_name)}</small></td>
      <td>${escapeHTML(row.item_name)} × ${row.quantity}<small>${formatTime(row.created_at)}</small></td>
      <td>${escapeHTML(row.owner_name || row.owner_id || "未归属")}</td></tr>`).join("")}</tbody></table></div>
      <label class="field">归属成员<select class="input" id="legacy-owner"><option value="">请选择钉钉成员</option>
      ${members.map(row=>`<option value="${escapeHTML(row.user_id)}">${escapeHTML([row.name,row.departments,row.user_id].filter(Boolean).join(" · "))}</option>`).join("")}</select></label>`
      :`<p class="muted">${q?"没有找到相符历史记录。":"搜索历史记录并勾选已核实的单据，员工即可在个人记录中查看。"}</p>`}
    <div class="modal-footer"><button class="button button-secondary" data-action="close-modal">关闭</button>
      ${rows.length?'<button class="button button-secondary" data-action="legacy-claim-unmap">取消归属</button><button class="button button-primary" data-action="legacy-claim-save">确认归属</button>':""}</div>`,true);
}

function inventoryWarehouseName(item) {
  return state.data.warehouses?.find(row=>row.id===item.storage_warehouse_id)?.name || "";
}

function inventoryBalancesByItem() {
  const warehouses=new Map((state.data.warehouses||[]).map(row=>[row.id,row.name]));
  const byItem=new Map();
  for (const balance of state.data.inventoryWarehouseBalances||[]) {
    const rows=byItem.get(balance.item_id)||[];
    rows.push({...balance,name:warehouses.get(balance.warehouse_id)});
    byItem.set(balance.item_id,rows);
  }
  return byItem;
}

function inventoryBalances(item,byItem) {
  return byItem.get(item.id)||[{warehouse_id:1,name:state.data.warehouses?.find(row=>row.id===1)?.name||"行政办公室",
    quantity:item.primary_stock??item.stock,available:item.primary_stock??item.stock,location_name:item.storage_location}];
}

function inventoryWarehouseChoices() {
  const warehouses=state.data.warehouses||[];
  return warehouses.filter(row=>row.active!==0);
}

function inventoryWarehouseOptions(selected,includeAll=false) {
  return (includeAll?'<option value="">全部库存位置</option>':"")+inventoryWarehouseChoices().map(row=>
    `<option value="${row.id}" ${row.id===selected?"selected":""}>${escapeHTML(row.name)}</option>`).join("");
}

function selectedInventoryWarehouse() {
  return inventoryWarehouseChoices().find(row=>row.id===Number(state.inventoryLocation));
}

function selectedCatalogWarehouseId() {
  const id=Number(state.inventoryLocation);
  return Number.isSafeInteger(id)&&id>0 ? id : 0;
}

function catalogScopeId(warehouseId) {
  return state.data.categories.some(row=>row.warehouse_id===warehouseId) ? warehouseId : 1;
}

function warehouseCatalog(warehouseId) {
  const belongsToWarehouse=row=>!warehouseId || (row.warehouse_id ?? 1)===warehouseId;
  const categories=state.data.categories.filter(belongsToWarehouse);
  const categoryIds=new Set(categories.map(row=>row.id));
  const subcategories=state.data.subcategories.filter(row=>categoryIds.has(row.category_id) && belongsToWarehouse(row));
  return {categories,subcategories};
}

function inventoryBalanceAt(balances,warehouse) {
  return balances.find(row=>row.warehouse_id===warehouse.id)||
    {warehouse_id:warehouse.id,name:warehouse.name,quantity:0,held:0,available:0,stock_recorded:0};
}

function itemInWarehouse(item,balances,warehouseId) {
  if ((item.warehouse_id ?? 1)===warehouseId) return true;
  if (item.storage_warehouse_id===warehouseId) return true;
  const balance=balances.find(row=>row.warehouse_id===warehouseId);
  // An unassigned legacy deficit remains visible in the office's accounting view.
  return Boolean(balance && (balance.quantity>0 || balance.held>0 ||
    (balance.quantity<0 && !item.storage_warehouse_id)));
}

function matchesInventoryStatus(item,balances,filter) {
  if (!["office-empty","warehouse-empty","uncounted","transfer-needed"].includes(filter)) return matchesStockFilter(item,filter);
  if (Number(item.active??1)!==1) return false;
  if (filter==="uncounted") return balances.some(row=>row.stock_recorded===0);
  if (filter==="transfer-needed") return state.data.transferSuggestions?.some(row=>row.item_id===item.id);
  return balances.some(row=>(row.warehouse_id===1)===(filter==="office-empty") && row.stock_recorded!==0 && row.quantity===0);
}

function filteredInventory(byItem=inventoryBalancesByItem(),warehouse=selectedInventoryWarehouse()) {
  const query = searchTerms(state.search);
  const filter=state.stockFilter||"";
  const rows=state.data.inventory.filter((item) => {
    const balances=inventoryBalances(item,byItem);
    const locations=warehouse?[warehouse.name]:inventoryWarehouseChoices()
      .filter(row=>itemInWarehouse(item,balances,row.id)).map(row=>row.name);
    const scoped=warehouse?[inventoryBalanceAt(balances,warehouse)]:balances;
    const stockItem=warehouse?{...item,stock:scoped[0]?.quantity??0}:item;
    const statusMatch=!(warehouse && filter==="empty" && scoped[0].stock_recorded===0) &&
      matchesInventoryStatus(stockItem,scoped,filter);
    const locationMatch=!warehouse||itemInWarehouse(item,balances,warehouse.id);
    return (!state.inventoryCategory || item.category_code === state.inventoryCategory) &&
      (!state.inventorySubcategory || item.subcategory_id === state.inventorySubcategory) &&
      statusMatch && locationMatch && matchesSearch(query,itemSearchFields(item),...locations);
  });
  if (!warehouse) return rows;
  const sufficient=[];
  const others=[];
  for (const item of rows) {
    const balance=inventoryBalanceAt(inventoryBalances(item,byItem),warehouse);
    const hasSufficientStock=Number(item.active??1)===1&&balance.stock_recorded!==0&&
      balance.available>0&&balance.quantity>=item.safety_stock;
    (hasSufficientStock?sufficient:others).push(item);
  }
  return [...sufficient,...others];
}

function renderInventory() {
  const stockFilter = state.stockFilter || "";
  const byItem=inventoryBalancesByItem();
  const warehouse=selectedInventoryWarehouse();
  const {categories,subcategories}=warehouseCatalog(warehouse?.id);
  const warehouseNames=new Map(inventoryWarehouseChoices().map(row=>[row.id,row.name]));
  const categoryWarehouseName=row=>warehouseNames.get(row.warehouse_id??1) || `仓库 #${row.warehouse_id??1}`;
  const categoryLabels=new Map(categories.map(row=>[row.id,warehouse?row.name:`${row.name} · ${categoryWarehouseName(row)}`]));
  const category=categories.find(row=>row.code===state.inventoryCategory);
  if (!category) state.inventoryCategory="";
  const categoryOptions=subcategories.filter(row=>row.category_id===category?.id);
  if (!categoryOptions.some(row=>row.id===state.inventorySubcategory)) state.inventorySubcategory=null;
  const filtered = filteredInventory(byItem,warehouse);
  const locationTools=locationSelectionTools(filtered);
  const subcategoryFilter = categoryOptions.length ? `<select id="inventory-subcategory" class="select" aria-label="物品小类"><option value="">全部小类</option>${categoryOptions.map((row)=>`<option value="${row.id}" ${row.id===state.inventorySubcategory?"selected":""}>${escapeHTML(row.name)}</option>`).join("")}</select>` : "";
  const actions = `<button class="button button-secondary" data-action="export-filtered-inventory">${icon("download", "icon-sm")}导出筛选结果</button><button class="button button-primary" data-action="new-item">${icon("plus", "icon-sm")}新增物品</button><button class="button button-secondary" data-action="open-inventory-import" ${state.data.referenceOnly?"disabled":""}>导入库存</button>`;
  return `${hero("库存与分类", "管理分类、库存与安全库存。", actions)}
  <div class="filters inventory-filters"><label class="search">${icon("search", "icon-sm")}<input id="inventory-search" value="${escapeHTML(state.search)}" placeholder="搜索物品、SKU 或仓库"></label><select id="inventory-category" class="select" aria-label="物品大类"><option value="">全部大类</option>${categories.map((row) => `<option value="${escapeHTML(row.code)}" ${row.code === state.inventoryCategory ? "selected" : ""}>${escapeHTML(categoryLabels.get(row.id))}</option>`).join("")}</select>${subcategoryFilter}<select id="inventory-location" class="select" aria-label="库存位置">${inventoryWarehouseOptions(warehouse?.id,true)}</select><select id="inventory-stock-filter" class="select" aria-label="库存状态">${Object.entries({"":"在用物品", all:"全部物品", alerts:"全部异常", negative:"负库存", empty:warehouse?"本仓缺货":"总库存缺货", low:"低库存","office-empty":"办公室缺货","warehouse-empty":"仓库缺货","uncounted":"待盘点","transfer-needed":"待调拨",inactive:"已停用"}).map(([value, label]) => `<option value="${value}" ${value === stockFilter ? "selected" : ""}>${label}</option>`).join("")}</select><button class="button button-secondary" data-action="new-category">${icon("plus", "icon-sm")}新增大类</button></div>
  <div class="inventory-layout"><aside class="panel"><div class="panel-header"><div><div class="panel-title">分类层级</div><div class="panel-subtitle">${categories.length} 个大类 · ${subcategories.length} 个小类${warehouse?" · "+escapeHTML(warehouse.name):""}</div></div></div><div class="catalog-tree">${catalogTree(categories,subcategories,byItem,warehouse?.id,categoryWarehouseName)}</div></aside><section class="panel" id="inventory-results" tabindex="-1" aria-labelledby="inventory-results-title"><div class="panel-header"><div><div id="inventory-results-title" class="panel-title">物品明细</div><div class="panel-subtitle">${filtered.length} 项物品${warehouse?" · "+escapeHTML(warehouse.name):""}</div></div></div>${locationTools}${inventoryList(filtered,byItem,warehouse)}</section></div>`;
}

function focusInventoryResults() {
  const results=document.querySelector("#inventory-results");
  results?.focus({preventScroll:true});
  results?.scrollIntoView({block:"start",behavior:"instant"});
}

function catalogTree(categories,subcategories,byItem,warehouseId,warehouseName) {
  if (!categories.length) return empty("boxes",warehouseId?"当前仓库暂无分类":"暂无分类","可通过「新增大类」建立分类");
  const inventory=(state.data.inventory||[]).filter(item=>(!warehouseId || itemInWarehouse(item,inventoryBalances(item,byItem),warehouseId)));
  const counts=new Map();
  for (const item of inventory) counts.set(item.subcategory_id,(counts.get(item.subcategory_id)||0)+1);
  return categories.map((category) => {
    const selected=category.code===state.inventoryCategory && !state.inventorySubcategory;
    return `<div class="catalog-group"><div class="catalog-head">
      <button class="catalog-name catalog-head-left" data-action="view-catalog" data-kind="category" data-id="${category.id}" aria-pressed="${selected}">${icon(category.code === "gift" ? "gift" : "office", "icon-sm")}<span>${escapeHTML(category.name)}${warehouseId?"":`<small class="catalog-warehouse-label">${escapeHTML(warehouseName(category))}</small>`}</span></button>
      ${catalogEditButton(category,"category")}</div>
      <div class="catalog-meta"><span class="catalog-visibility ${category.employee_visible?"is-open":""}"><span class="dot"></span>${category.employee_visible?"员工可领":"未开放领用"}</span>
        <button class="catalog-add" aria-label="添加${escapeHTML(category.name)}的小类" data-action="new-subcategory" data-category-id="${category.id}">${icon("plus","icon-sm")}新增小类</button></div>
      ${subcategories.filter((row)=>row.category_id===category.id).map((sub) => {
        return `<div class="catalog-sub"><button class="catalog-name" data-action="view-catalog" data-kind="subcategory" data-id="${sub.id}" aria-pressed="${sub.id===state.inventorySubcategory}">${escapeHTML(sub.name)}</button><span class="catalog-actions"><span class="catalog-count" title="物品种类">${counts.get(sub.id)||0}</span>${catalogEditButton(sub,"subcategory")}</span></div>`;
      }).join("")}</div>`;
  }).join("");
}

function catalogEditButton(row, kind) {
  return `<button class="icon-button catalog-edit" data-action="edit-catalog" data-kind="${kind}" data-id="${row.id}" title="编辑" aria-label="编辑${escapeHTML(row.name)}">${icon("edit","icon-sm")}</button>`;
}

function inventoryWarehouseCell(item,balances,warehouse=null) {
  const unit=escapeHTML(item.unit);
  const rows=warehouse?balances.filter(row=>row.warehouse_id===warehouse.id):balances;
  return `<ul class="inventory-warehouse-list">${rows.map(row=>`
    <li class="inventory-warehouse-row">
      <span><strong>${escapeHTML(row.name)}</strong>${row.warehouse_id===item.storage_warehouse_id?'<span class="inventory-warehouse-registration" title="登记的库存位置">存放登记</span>':""}</span>
      <span class="inventory-warehouse-qty">${row.stock_recorded===0?"待盘点":row.quantity+" "+unit}</span>
      ${row.held>0?`<small class="muted inventory-warehouse-held">可用 ${row.available} ${unit} · 已预占 ${row.held} ${unit}</small>`:""}
    </li>`).join("")}</ul>`;
}

function inventoryStockPresentation(item,balances,pending,allBalances=balances) {
  const badge=(label,tone)=>`<span class="badge badge-${tone}"><span class="dot"></span>${escapeHTML(label)}</span>`;
  if (Number(item.active??1)!==1) return {status:[badge("已停用","neutral")],actions:""};
  const supplies=allBalances.filter(row=>row.warehouse_id!==1);
  const source=supplies.filter(row=>row.available>0).sort((a,b)=>b.available-a.available)[0];
  const alerts=[];
  const actions=[];
  const addAction=(action,label,warehouse,fromSource=false)=>{
    if (state.data.referenceOnly) return;
    const attribute=fromSource?"data-source":"data-warehouse";
    actions.push(`<button class="button button-secondary button-small" data-action="${action}" data-id="${item.id}"
      ${attribute}="${warehouse.warehouse_id}" title="${escapeHTML(label+" · "+warehouse.name)}">${label}</button>`);
  };
  for (const row of balances) {
    const office=row.warehouse_id===1;
    const name=office?"办公室":row.name;
    if (row.quantity<0) {
      alerts.push(badge(name+"负库存","danger"));
      continue;
    }
    if (row.available>0) continue;
    if (row.stock_recorded===0) {
      alerts.push(badge(name+"待盘点","warning"));
      addAction("record-warehouse-count","去盘点",row);
      continue;
    }
    if (row.held>0 && row.quantity>0) {
      alerts.push(badge(name+"已预占","warning"));
      if (adminPermission("review")) addAction("review-stock-holds","查看待确认",row);
      continue;
    }
    alerts.push(badge(office?"办公室缺货":supplies.length===1?"仓库缺货":name+"缺货","danger"));
    if (office && source) addAction("warehouse-transfer","去调拨",source,true);
    else if (!office || !supplies.length) {
      const existing=pending.has(row.warehouse_id);
      addAction(existing?"item-replenishment":"generate-replenishment",existing?"查看补货单":"去补货",row);
    }
  }
  const low=Number(item.stock)<Number(item.safety_stock);
  return {status:alerts.length?alerts:[badge(low?"低库存":"库存充足",low?"warning":"success")],actions:actions.join("")};
}

function locationSelectionTools(rows) {
  const deletion=state.view==="inventory" && canWriteItemDeletion();
  if (state.data.referenceOnly && !deletion) return "";
  state.locationScope=rows;
  const previous=state.locationSelection;
  state.locationSelection=new Set(previous ? rows.filter(item=>previous.has(item.id)).map(item=>item.id) : []);
  return `<div class="location-batch-bar" aria-label="物品批量操作">
    <label><input type="checkbox" id="location-select-filtered" ${rows.length?"":"disabled"}> 全选筛选结果（${rows.length}）</label>
    <span id="location-selection-count" class="muted" role="status"></span>
    <div class="location-batch-actions">
      <button class="button button-ghost button-small" data-action="location-clear" hidden>清除选择</button>
      ${state.data.referenceOnly?"":'<button class="button button-primary button-small" data-action="location-assign" disabled>批量修改库存位置</button>'}
      ${deletion?'<button class="button button-secondary button-small action-danger" data-action="delete-selected-items" disabled>删除已选</button>':""}
    </div>
  </div>`;
}

function locationCheckbox(item) {
  return `<input type="checkbox" data-location-select="${item.id}" aria-label="选择 ${escapeHTML(item.name)}">`;
}

function syncLocationSelection() {
  const scope=app.querySelector("#location-select-filtered");
  if (!scope) return;
  const count=state.locationSelection.size;
  scope.checked=count>0 && count===state.locationScope.length;
  scope.indeterminate=count>0 && !scope.checked;
  const boxes=[...app.querySelectorAll("[data-location-select]")];
  for (const box of boxes) box.checked=state.locationSelection.has(Number(box.dataset.locationSelect));
  const page=app.querySelector("#locations-select-all");
  if (page) {
    page.checked=boxes.length>0 && boxes.every(box=>box.checked);
    page.indeterminate=!page.checked && boxes.some(box=>box.checked);
  }
  app.querySelector("#location-selection-count").textContent=`已选 ${count} 项`;
  app.querySelector('[data-action="location-clear"]').hidden=count===0;
  const assign=app.querySelector('[data-action="location-assign"]');
  if (assign) assign.disabled=count===0;
  const remove=app.querySelector('[data-action="delete-selected-items"]');
  if (remove) {
    const eligible=state.locationScope.filter(item=>state.locationSelection.has(item.id)&&canDeleteInventoryItem(item)).length;
    remove.disabled=!eligible;
    remove.textContent=eligible?`删除已选（${eligible}）`:"删除已选";
  }
}

function inventoryList(rows,byItem,warehouse) {
  if (!rows.length) return empty("boxes", "没有匹配的物品", "调整搜索关键词后再试");
  const pendingByItem=new Map();
  for (const row of state.data.replenishments) {
    const warehouses=pendingByItem.get(row.item_id)||new Set();
    warehouses.add(row.target_warehouse_id??1);
    pendingByItem.set(row.item_id,warehouses);
  }
  return `<div class="inventory-stock-list${!state.data.referenceOnly||canWriteItemDeletion()?" has-location-selection":""}">
    <div class="inventory-stock-list-head" aria-hidden="true"><span>物品</span><span>${warehouse?"本仓库存":"总库存"}</span><span>状态</span></div>
    ${rows.map(item=>{
      const balances=inventoryBalances(item,byItem);
      const pending=pendingByItem.get(item.id)||new Set();
      const scoped=warehouse?inventoryBalanceAt(balances,warehouse):null;
      const stock=scoped?inventoryStockPresentation({...item,stock:scoped.quantity},[scoped],pending,balances):inventoryStockPresentation(item,balances,pending);
      const status=stock.status;
      const unit=escapeHTML(item.unit);
      const displayedQuantity=scoped?.stock_recorded===0?"待盘点":`${scoped?.quantity??item.stock} ${unit}`;
      const deletable=canWriteItemDeletion()&&canDeleteInventoryItem(item);
      return `<div class="inventory-stock-entry${deletable?" has-inventory-delete":""}">${!state.data.referenceOnly||canWriteItemDeletion()?locationCheckbox(item):""}
      ${deletable?`<button class="button button-ghost button-small action-danger inventory-row-delete" data-action="choose-item-delete" data-id="${item.id}" aria-label="删除${escapeHTML(item.name)}">删除</button>`:""}
      <details data-inventory-entry="${item.id}" ${state.openInventoryItems?.has(item.id)?"open":""}>
        <summary class="inventory-stock-summary">
          <span class="inventory-stock-name">${escapeHTML(item.name)}<small class="inventory-stock-location">${escapeHTML(warehouse?.name||inventoryWarehouseName(item)||"位置未登记")}</small></span>
          <span class="inventory-stock-total"><span class="sr-only">${warehouse?"本仓库存":"总库存"} </span>${displayedQuantity}</span>
          <span class="inventory-stock-overview">${status[0]}${status.length>1?`<span class="muted" aria-label="另有 ${status.length-1} 项状态">+${status.length-1}</span>`:""}</span>
          ${icon("chevron","icon-sm inventory-stock-chevron")}
        </summary>
        <div class="inventory-stock-detail">
          <div class="inventory-stock-meta muted">
            <span>${escapeHTML([item.category_name,item.subcategory_name].filter(Boolean).join(" / "))}</span>
            ${item.sku?`<span>SKU ${escapeHTML(item.sku)}</span>`:""}
            <span>安全库存 ${item.safety_stock==null?"未设":item.safety_stock+" "+unit}</span>
            ${item.claim_access && item.claim_access!=="open"?`<span class="item-access-tag">${itemClaimAccessLabels[item.claim_access]}</span>`:""}
          </div>
          <div class="inventory-stock-breakdown"><strong>${warehouse?escapeHTML(warehouse.name)+"库存":"分仓库存"}</strong>${inventoryWarehouseCell(item,balances,warehouse)}</div>
          <div class="inventory-stock-detail-tools">
            <div><strong>状态</strong><div class="inventory-stock-status">${stock.status.join("")}</div></div>
            <div><strong>库存处理</strong><div class="inventory-stock-actions">${stock.actions||'<span class="muted">—</span>'}</div></div>
            <div><strong>操作</strong><div class="inventory-stock-actions">
              <button class="button button-secondary button-small" data-action="stock-history" data-id="${item.id}" data-warehouse="${warehouse?.id||""}">库存流水</button>
              <button class="button button-secondary button-small" data-action="edit-item" data-id="${item.id}" aria-label="编辑${escapeHTML(item.name)}">编辑</button>
            </div></div>
          </div>
        </div>
      </details></div>`;
    }).join("")}
  </div>`;
}

function warehouseOptions(selected, placeholder = "请选择仓库") {
  const options=(state.warehouseData?.warehouses || state.data.warehouses || []).map(row=>
    `<option value="${row.id}" ${row.id===selected?"selected":""}>${escapeHTML([row.name,row.address].filter(Boolean).join(" · "))}</option>`).join("");
  return (placeholder?`<option value="">${escapeHTML(placeholder)}</option>`:"")+options;
}

function transferSourceOptions(selected) {
  const warehouses=state.warehouseData?.warehouses||state.data.warehouses||[];
  return '<option value="">请选择调出仓库</option>'+warehouses.filter(row=>row.id!==1).map(row=>
    `<option value="${row.id}" ${row.id===selected?"selected":""}>${escapeHTML(row.name)}${row.address?" · "+escapeHTML(row.address):""}</option>`).join("");
}

async function loadWarehouseData() {
  state.warehouseData=await api("/api/warehouses");
  if (state.view === "warehouse" || state.view==="replenishment") render();
}

function warehousePage(rows) {
  const size=15;
  const pages=Math.max(1,Math.ceil(rows.length/size));
  const page=Math.max(1,Math.min(pages,state.warehousePage || 1));
  return {page,pages,visible:rows.slice((page-1)*size,page*size)};
}

function warehousePager(page,pages) {
  return pages>1 ? `<div class="report-pages"><button class="button button-secondary" data-action="warehouse-page" data-page="${page-1}" ${page===1?"disabled":""}>上一页</button><span>第 ${page} / ${pages} 页</span><button class="button button-secondary" data-action="warehouse-page" data-page="${page+1}" ${page===pages?"disabled":""}>下一页</button></div>` : "";
}

function warehouseAddressSettings() {
  const warehouses=state.warehouseData?.warehouses||state.data.warehouses||[];
  return `<section class="panel overview-panel"><div class="panel-header"><h2>仓库地址</h2><button class="button button-primary" data-action="warehouse-edit">添加仓库</button></div>
    ${warehouses.map(row=>`<div class="warehouse-address-row"><div><strong>${escapeHTML(row.name)}</strong><small>${escapeHTML(row.address||"地址待填写")}</small></div>
      <div class="inline-actions"><button class="button button-ghost" data-action="warehouse-edit" data-id="${row.id}">编辑地址</button>
      ${row.id===1?"":`<button class="button button-ghost action-danger" data-action="warehouse-delete" data-id="${row.id}" aria-label="删除${escapeHTML(row.name)}">删除</button>`}</div></div>`).join("")}
  </section>`;
}

function officeTransferHistoryRows() {
  return (state.warehouseData?.transfers||[]).filter(row=>row.destination_id===1);
}

function warehouseTransferHistory() {
  const transfers=officeTransferHistoryRows();
  const items=new Map(state.data.inventory.map(item=>[item.id,item]));
  return `<section class="panel overview-panel"><div class="panel-header"><div><h2>调拨记录</h2><small class="muted">最近 ${transfers.length} 条明细</small></div>
    ${operationExportButton("transfer-history","导出调拨记录",transfers.length)}</div>
    ${transfers.length?`<div class="table-wrap"><table><thead><tr><th>物品</th><th>调出仓</th><th>调入仓</th><th>数量</th><th>操作人</th><th>时间</th></tr></thead><tbody>
      ${transfers.map(row=>{const item=items.get(row.item_id);return `<tr><td>${escapeHTML(item?.name||"已归档物品")}</td><td>${escapeHTML(row.source_name)}</td><td>${escapeHTML(row.destination_name)}</td><td>${row.quantity} ${escapeHTML(item?.unit)}</td><td>${escapeHTML(row.actor_name||"—")}</td><td>${formatTime(row.created_at)}</td></tr>`;}).join("")}
    </tbody></table></div>`:empty("clipboard","暂无调拨记录","")}</section>`;
}

function workflowModal(title, fields, action, id = "", allowReference = false, submitLabel = "保存") {
  openModal(`<div class="modal-header"><h2>${escapeHTML(title)}</h2></div>${fields}<div class="modal-footer"><button class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" data-action="${action}" data-id="${escapeHTML(id)}" ${state.data.referenceOnly && !(allowReference && state.data.metadataEditable) ? "disabled" : ""}>${escapeHTML(submitLabel)}</button></div>`);
}

function warehouseTransferModal(sourceId,quantities=new Map()) {
  const office=(state.warehouseData?.warehouses||state.data.warehouses||[]).find(row=>row.id===1);
  if (!office) return toast("办公室档案不可用，请刷新后再试");
  state.transferAttempt=null;
  state.transferSource=null;
  state.transferDefaults=sourceId ? {quantities,sourceId} : null;
  openModal(`<div class="modal-header"><h2>调拨明细</h2><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon("x","icon-sm")}</button></div>
    <div class="form-stack">
      <div class="field-grid"><label class="field">调出仓库<select class="input" id="transfer-source">${transferSourceOptions(sourceId)}</select></label>
      <label class="field">调入办公室<input class="input" id="transfer-destination" value="${escapeHTML([office.name,office.address].filter(Boolean).join(" · "))}" readonly></label></div>
      <p id="transfer-warehouse-hint" class="muted" role="status"></p>
      <section id="transfer-detail" class="transfer-detail" hidden>
        <div class="employee-claim-columns"><strong>调拨明细</strong><span>点数字可直接输入</span></div>
        <input class="input" id="transfer-search" type="search" aria-label="搜索调拨物品" placeholder="搜索物品名称或 SKU">
        <div id="transfer-list" class="employee-claim-list"></div>
        <p id="transfer-empty" class="muted" hidden></p>
      </section>
    </div>
    <div class="modal-footer employee-claim-footer"><p id="transfer-summary" role="status"></p>
      ${operationExportButton("transfer-detail","导出调拨明细",0)}
      <button class="button button-primary" data-action="warehouse-transfer-save" disabled>确认调拨</button></div>`,true);
  updateTransferWarehouses();
}

function updateTransferWarehouses() {
  const source=modalRoot.querySelector("#transfer-source");
  const sourceId=Number(source.value);
  const ready=sourceId>1;
  modalRoot.querySelector("#transfer-warehouse-hint").textContent=ready?"":"选择有库存的调出仓库，再添加物品。";
  modalRoot.querySelector("#transfer-detail").hidden=!ready;
  if (ready && state.transferSource!==sourceId) {
    const quantities=state.transferDefaults?.sourceId===sourceId ? state.transferDefaults.quantities : new Map();
    state.transferDefaults=null;
    state.transferSource=sourceId;
    modalRoot.querySelector("#transfer-search").value="";
    const items=new Map(state.data.inventory.map(row=>[row.id,row]));
    const balances=(state.warehouseData?.balances||[]).filter(row=>row.warehouse_id===sourceId && (row.available??row.quantity)>0 &&
      items.has(row.item_id) && Number(items.get(row.item_id).active??1)===1);
    balances.sort((a,b)=>Number(quantities.has(b.item_id))-Number(quantities.has(a.item_id)));
    modalRoot.querySelector("#transfer-list").innerHTML=balances.map(({item_id,quantity,available=quantity})=>{
      const item=items.get(item_id);
      const name=escapeHTML(item.name);
      const selected=Math.min(Number(available),quantities.get(item_id)||0);
      return `<div class="employee-claim-row${selected?" is-selected":""}" data-transfer-item="${item_id}" data-search="${itemSearchText(item)}" data-limit="${available}">
        <div class="employee-claim-description"><strong>${name}</strong><small>${escapeHTML(item.sku||item.subcategory_name||"")}</small><span class="claim-stock-available">最多可调 ${available} ${escapeHTML(item.unit)}</span></div>
        <div class="claim-quantity-field"><div class="claim-stepper">
          <button class="claim-step-minus" type="button" data-transfer-step="-1" aria-label="减少${name}" ${selected?"":"disabled"}>${icon("minus","icon-sm")}</button>
          <input type="text" inputmode="numeric" autocomplete="off" value="${selected}" data-transfer-qty aria-label="${name}调拨数量" aria-describedby="transfer-error-${item_id}">
          <button class="claim-step-plus" type="button" data-transfer-step="1" aria-label="增加${name}" ${selected>=available?"disabled":""}>${icon("plus","icon-sm")}</button>
        </div><small class="claim-quantity-error" id="transfer-error-${item_id}" hidden></small></div>
      </div>`;
    }).join("");
    filterTransferItems();
  }
  updateTransferSummary();
}

function filterTransferItems() {
  const terms=searchTerms(modalRoot.querySelector("#transfer-search").value);
  const rows=[...modalRoot.querySelectorAll("[data-transfer-item]")];
  for (const row of rows) row.hidden=!matchesSearch(terms,row.dataset.search);
  const empty=modalRoot.querySelector("#transfer-empty");
  empty.textContent=rows.length?"没有匹配的物品":"调出仓暂无可调拨库存";
  empty.hidden=rows.some(row=>!row.hidden);
}

function takeTransferLines() {
  const lines=[];
  let invalid=false;
  for (const row of modalRoot.querySelectorAll("[data-transfer-item]")) {
    const quantity=readEmployeeClaimQuantity(row.querySelector("[data-transfer-qty]"));
    if (quantity===null || quantity>Number(row.dataset.limit)) invalid=true;
    else if (quantity>0) lines.push({itemId:Number(row.dataset.transferItem),quantity});
  }
  return {lines,invalid};
}

function updateTransferSummary() {
  const {lines,invalid}=takeTransferLines();
  const summary=modalRoot.querySelector("#transfer-summary");
  const button=modalRoot.querySelector('[data-action="warehouse-transfer-save"]');
  const exportButton=modalRoot.querySelector('[data-export-kind="transfer-detail"]');
  summary.textContent=invalid?"请检查调拨数量":lines.length>100?"单次最多调拨 100 种物品":lines.length?"已选 "+lines.length+" 种 · "+lines.reduce((sum,row)=>sum+row.quantity,0)+" 件":"尚未选择物品";
  button.disabled=modalRoot.querySelector("#transfer-detail").hidden || invalid || !lines.length || lines.length>100 || Boolean(button.dataset.pending);
  exportButton.disabled=invalid || !lines.length || Boolean(button.dataset.pending);
}

function updateTransferQuantity(input,normalize=false) {
  const row=input.closest("[data-transfer-item]");
  const quantity=readEmployeeClaimQuantity(input);
  const available=Number(row.dataset.limit);
  const error=row.querySelector(".claim-quantity-error");
  const message=quantity===null?"请输入整数":quantity>available?"超过可调数量":"";
  error.textContent=message;
  error.hidden=!message;
  input.setAttribute("aria-invalid",String(Boolean(message)));
  if (normalize && !message) input.value=String(quantity);
  row.classList.toggle("is-selected",!message && quantity>0);
  row.querySelector(".claim-step-minus").disabled=!message && quantity===0;
  row.querySelector(".claim-step-plus").disabled=!message && quantity===available;
  updateTransferSummary();
}

function qrEntries() {
  const defaults = [{code:"welcome-kit",name:"入职工具包",target:"welcome-kit"}];
  // Only the legacy preview has virtual category codes. Live lists use saved QR records.
  if (state.data.user.source==="preview") defaults.push(...state.data.categories.filter(row=>row.generate_claim_qr!==0).map(row=>({...row,target:row.code})));
  const entries = new Map(defaults.map((row)=>[row.code,row]));
  for (const row of state.claimQrs || []) entries.set(row.code,row);
  const categoryCodes=new Set(state.data.categories.map((row)=>row.code));
  return [...entries.values()].filter((row)=>!row.deleted &&
    (row.target==="welcome-kit" || row.target==="custom-items" || categoryCodes.has(row.target)));
}

function renderWarehouse() {
  const tab=state.warehouseTab || "locations";
  const header=`<header class="overview-header"><h1>仓库管理</h1></header><nav class="filters warehouse-tabs" aria-label="仓库管理分区">${[["locations","分仓库存"],["settings","仓库档案"]].map(([key,label])=>`<button class="button ${key===tab?"button-primary":"button-secondary"}" aria-pressed="${key===tab}" data-action="warehouse-tab" data-tab="${key}">${label}</button>`).join("")}</nav>`;
  if (tab==="settings") return `<div class="overview">${header}${warehouseAddressSettings()}</div>`;
  const inventory = state.data.inventory.filter(item=>Number(item.active??1)===1);
  const choices=inventoryWarehouseChoices();
  const warehouseId=(choices.find(row=>row.id===state.locationWarehouse)||choices[0])?.id??1;
  const balancesByItem=inventoryBalancesByItem();
  const balances=new Map(inventory.map(item=>[item.id,inventoryBalances(item,balancesByItem).find(row=>row.warehouse_id===warehouseId)]));
  const terms=searchTerms(state.warehouseLocationSearch);
  const rows = inventory.filter(item=>itemInWarehouse(item,inventoryBalances(item,balancesByItem),warehouseId)&&matchesSearch(terms,itemSearchFields(item)));
  const {page,pages,visible}=warehousePage(rows);
  const locationTools=locationSelectionTools(rows);

  return `<div class="overview">${header}
    <section class="panel overview-panel"><div class="panel-header"><h2>分仓库存 <small>${rows.length} 项</small></h2><button class="button button-secondary button-small" data-action="start-online-count" data-warehouse="${warehouseId}" ${state.data.referenceOnly?"disabled":""}>在线盘点</button></div><div class="filters warehouse-location-tools"><label class="search">${icon("search","icon-sm")}<input type="search" id="warehouse-location-search" aria-label="搜索存放物品" placeholder="名称或 SKU" value="${escapeHTML(state.warehouseLocationSearch||"")}"></label><label>仓库 <select id="location-warehouse" class="select">${inventoryWarehouseOptions(warehouseId)}</select></label></div>
    ${locationTools}${rows.length ? `<div class="table-wrap mobile-warehouse"><table><thead><tr>${state.data.referenceOnly?"":'<th><input type="checkbox" id="locations-select-all" aria-label="选择本页全部物品"></th>'}<th>物品</th><th>分类</th><th>账面 / 预占 / 可用</th><th>库存位置</th></tr></thead><tbody>
    ${visible.map(item=>{
      const balance=balances.get(item.id);
      const summary=balance && balance.stock_recorded!==0?`${balance.quantity} / ${balance.held??0} / ${balance.available} ${escapeHTML(item.unit)}`:"待盘点";
      return `<tr>${state.data.referenceOnly?"":`<td>${locationCheckbox(item)}</td>`}<td><button class="item-detail-link" data-action="stock-history" data-id="${item.id}" data-warehouse="${warehouseId}">${escapeHTML(item.name)}</button></td><td>${escapeHTML(item.category_name)}</td><td>${summary}</td><td>${escapeHTML(inventoryWarehouseName(item)||"未登记")}</td></tr>`;
    }).join("")}
    </tbody></table></div>${warehousePager(page,pages)}` : empty("boxes","暂无物品","")}</section></div>`;
}

function receiptTable(rows) {
  if (!rows.length) return empty("clipboard", "暂无入库记录", "");
  return `<div class="table-wrap"><table><thead><tr><th>物品</th><th>入库数量</th><th>仓库地址</th><th>操作人</th><th>入库时间</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${escapeHTML(row.item_name)}</td><td>${row.quantity} ${escapeHTML(row.unit)}</td><td>${escapeHTML([row.warehouse_name,row.warehouse_address].filter(Boolean).join(" · ") || "未登记")}</td><td>${escapeHTML(row.completed_by_name || "—")}</td><td>${formatTime(row.updated_at)}</td></tr>`).join("")}</tbody></table></div>`;
}

function movementTable(rows) {
  if (!rows.length) return empty("clipboard","暂无库存流水","流水从本次功能启用后开始记录");
  const labels = {claim:"领用",claim_edit:"改单",claim_delete:"领用退回",adjustment:"盘点调整",loss:"盘亏",replenishment:"入库",import:"库存导入",opening:"建档库存",transfer:"调拨"};
  const source=row=>row.receipt_document
    ? `<button class="button button-ghost button-small" data-action="open-receipt-document" data-id="${escapeHTML(row.receipt_document)}">${escapeHTML(row.receipt_document)}</button>`
    : escapeHTML(row.source_id || "—");
  return `<div class="table-wrap"><table><thead><tr><th>类型</th><th>仓库</th><th>总库存变动前</th><th>总库存变动后</th><th>来源</th><th>操作人</th><th>原因</th><th>时间</th></tr></thead><tbody>${rows.map((row) => `<tr><td>${labels[row.source] || "调整"}</td><td>${escapeHTML(row.warehouse_name || "—")}</td><td>${row.stock_before??"—"}</td><td>${row.stock_after??"—"}</td><td>${source(row)}</td><td>${escapeHTML(row.actor_name || "—")}</td><td>${escapeHTML(row.reason || "—")}</td><td>${formatTime(row.created_at)}</td></tr>`).join("")}</tbody></table></div>`;
}

async function loadReceipts() {
  if (state.data.user.source !== "preview") state.receipts=(await api("/api/replenishments/history")).rows;
  if (state.view === "replenishment") render();
}

async function saveReplenishmentQuantity(row, quantity) {
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw new Error("请输入正整数");
  await api("/api/replenishments/" + row.id, { method: "PATCH", body: JSON.stringify({ quantity }) });
  row.quantity = quantity;
  render();
}

async function warehouseAdjustmentModal(item,loss,warehouseId) {
  const data=await api("/api/warehouses");
  const active=warehouseId ? data.warehouses.find(row=>row.id===warehouseId) : data.warehouses[0];
  if (!active) return toast("仓库已变更，请刷新后重新选择");
  const balance=data.balances.find(row=>row.warehouse_id===active.id && row.item_id===item.id);
  const stock=balance?.quantity??0;
  openModal(`<div class="modal-header"><h2>${loss?"盘亏":"分仓盘点"} · ${escapeHTML(item.name)}</h2></div>
    <label class="field">仓库<select class="input" id="adjustment-warehouse" data-item="${item.id}" data-loss="${loss?"1":"0"}">${data.warehouses.map(w=>`<option value="${w.id}" ${w.id===active.id?"selected":""}>${escapeHTML(w.name)}</option>`).join("")}</select></label>
    <p>账面 ${stock} ${escapeHTML(item.unit)} · 预占 ${balance?.held??0} ${escapeHTML(item.unit)}</p>
    <label class="field">${loss?"盘亏数量":"实盘数量"}<input class="input" id="warehouse-count" type="number" min="${loss?1:0}" ${loss?`max="${Math.max(0,balance?.available??0)}"`:""}></label>
    <label class="field">原因<input class="input" id="warehouse-count-reason" maxlength="500"></label>
    <div class="modal-footer"><button class="button button-secondary" data-action="close-modal">取消</button>
    <button class="button button-primary" data-action="save-warehouse-count" data-id="${item.id}" data-stock="${stock}" data-loss="${loss?"1":"0"}">确认登记</button></div>`);
}

async function completeRows(rows) {
  if (!rows.length) return;
  const itemCount = new Set(rows.map((row) => row.item_id)).size;
  const payload=rows.map(({id,quantity,target_warehouse_id})=>({id,quantity,warehouseId:state.replenishmentWarehouses?.get(id)??target_warehouse_id??1}));
  const warehouses=new Map((state.data.warehouses||[]).map(row=>[row.id,row]));
  if (payload.some(row=>!warehouses.has(row.warehouseId))) return toast("仓库已变更，请重新选择入库仓库");
  const detail=rows.slice(0,8).map((row,index)=>{
    const warehouse=warehouses.get(payload[index].warehouseId);
    return [row.item_name,`${row.quantity} ${row.unit}`,warehouse.name,warehouse.address].filter(Boolean).join(" · ");
  }).join("\n")+(rows.length>8?"\n…":"");
  if (!window.confirm("确认入库 " + itemCount + " 种物品？\n\n" + detail)) return;
  const path = rows.length === 1 ? "/api/replenishments/" + rows[0].id + "/complete" : "/api/replenishments/complete-all";
  const result = await api(path, { method: "POST", body: JSON.stringify(rows.length === 1 ? payload[0] : { rows: payload }) });
  if (state.data.user.source === "preview") {
    state.receipts ||= [];
    for (const [index,row] of rows.entries()) {
      const item = state.data.inventory.find((item) => item.id === row.item_id);
      const warehouse=warehouses.get(payload[index].warehouseId);
      if (item) item.stock=Number(item.stock)+row.quantity;
      state.receipts.unshift({...row,warehouse_id:warehouse.id,warehouse_name:warehouse.name,warehouse_address:warehouse.address,
        completed_by_name:state.data.user.name,updated_at:new Date().toISOString()});
    }
    state.data.replenishments = state.data.replenishments.filter((row) => !rows.includes(row));
  } else {
    await refresh();
    await loadReceipts();
  }
  render();
  const completed = new Set(result.rows.filter((row) => row.status === "completed").map((row) => row.id));
  for (const id of completed) { state.replenishmentWarehouses?.delete(id); state.replenishmentSelection?.delete(id); }
  render();
  openModal(`<div class="modal-header"><h2>入库结果</h2></div><ul>${rows.map((row) => `<li>#${row.id} · ${escapeHTML(row.item_name)} · ${row.quantity} ${escapeHTML(row.unit)} · ${completed.has(row.id) ? "已入库" : "未入库，请核对状态、数量和仓库"}</li>`).join("")}</ul><div class="modal-footer"><button class="button button-primary" data-action="close-modal">完成</button></div>`);
}

function replenishmentWarehouseId() {
  return state.data.warehouses?.some(row=>row.id===state.replenishmentTarget) ? state.replenishmentTarget : 1;
}

function officeTransferGroups() {
  const items=new Map(state.data.inventory.map(item=>[item.id,item]));
  const sources=new Map((state.data.warehouses||[]).map(row=>[row.id,row]));
  const groups=new Map();
  for (const suggestion of state.data.transferSuggestions||[]) {
    const item=items.get(suggestion.item_id);
    const warehouse=sources.get(suggestion.warehouse_id);
    if (!item || !warehouse || suggestion.quantity<=0) continue;
    const group=groups.get(warehouse.id)||{warehouse,rows:[]};
    const quantity=Math.min(suggestion.quantity,Math.max(1,Number(item.safety_stock)||0));
    group.rows.push({item,available:suggestion.quantity,quantity});
    groups.set(warehouse.id,group);
  }
  return [...groups.values()];
}

function renderOfficeTransferQueue() {
  const selected=state.officeTransferSelection||new Set();
  const groups=officeTransferGroups();
  return `<section class="panel overview-panel">
    <div class="panel-header"><h2>待调拨清单</h2><div class="inline-actions">
      <button class="button button-secondary button-small" data-action="generate-transfer-list">生成调拨清单</button>
      ${operationExportButton("transfer-advice","导出调拨建议",groups.length)}
      <button class="button button-secondary button-small" data-action="warehouse-transfer">手动调拨</button></div></div>
    ${groups.length?groups.map(({warehouse,rows})=>{
      const count=rows.filter(({item})=>selected.has(`${warehouse.id}:${item.id}`)).length;
      return `<section class="office-transfer-group" aria-label="${escapeHTML(warehouse.name)}">
        <div class="panel-header"><h3>${escapeHTML(warehouse.name)}</h3>
          <button class="button button-primary button-small" data-action="open-office-transfer-batch" data-source="${warehouse.id}" ${count?"":"disabled"}>调拨已选（${count}）</button></div>
        <div class="table-wrap"><table><thead><tr><th><label class="replenishment-select-all"><input type="checkbox" data-office-transfer-all ${count===rows.length?"checked":""} aria-label="全选${escapeHTML(warehouse.name)}调拨清单"> 全选</label></th><th>物品</th><th>调出仓可用</th><th>建议调拨</th><th>操作</th></tr></thead><tbody>
          ${rows.map(({item,available,quantity})=>`<tr><td><input type="checkbox" data-office-transfer-select value="${item.id}" data-source="${warehouse.id}" ${selected.has(`${warehouse.id}:${item.id}`)?"checked":""} aria-label="选取${escapeHTML(item.name)}"></td>
            <td><strong>${escapeHTML(item.name)}</strong><small class="muted">${escapeHTML(item.sku||item.subcategory_name)}</small></td>
            <td>${available} ${escapeHTML(item.unit)}</td><td>${quantity} ${escapeHTML(item.unit)}</td>
            <td><button class="button button-ghost button-small" data-action="warehouse-transfer" data-id="${item.id}" data-source="${warehouse.id}">调拨明细</button></td></tr>`).join("")}
        </tbody></table></div></section>`;
    }).join(""):empty("boxes","暂无符合条件的调拨物品","办公室缺货且其他仓有可用库存时会显示在此。")}
  </section>`;
}

async function loadReplenishmentData() {
  if (state.receiptsView) return loadIntakeHistory();
  if (officeHasTransferSources()) return loadWarehouseData();
  return loadReceipts();
}

async function loadIntakeHistory(page=1) {
  const filters=state.receiptFilters||{};
  state.intakeHistory=await api("/api/replenishments/history?"+new URLSearchParams({...filters,page}));
  if (state.view==="replenishment" && state.receiptsView) render();
}

const accountingKinds={opening:"建档库存",receipt:"入库",receipt_reverse:"入库冲销",transfer_in:"调入",transfer_out:"调出",claim:"领用净变化",adjustment:"库存调整"};
const money=cents=>cents==null?"未登记":(cents/100).toFixed(2);

async function loadStockAccounting() {
  const month=state.accountingMonth||localDate().slice(0,7);
  const request=state.accountingRequest={};
  const data=await api("/api/inventory/accounting?month="+encodeURIComponent(month));
  if (state.accountingRequest!==request) return;
  state.accounting=data;
  if (state.view==="accounting") render();
}

function accountingRows(rows) {
  const filter=state.accountingFilters||{};
  return rows.filter(row=>(!filter.warehouse || String(row.warehouse_id??"unknown")===filter.warehouse) &&
    (!filter.category || row.category===filter.category) &&
    normalizeSearch([row.name,row.sku,row.category,row.subcategory].join(" ")).includes(normalizeSearch(filter.q||"")));
}

function accountingBalanceCells(row) {
  return [row.warehouse,row.name,row.sku,row.unit,row.begin,row.opening,row.receipt,row.receipt_reverse,row.transfer_in,
    -row.claim,row.transfer_out ? -row.transfer_out : 0,row.adjustment,row.end];
}

const balanceHead=["仓库","物品","SKU","单位","期初","建档库存","入库","入库冲销","调入","领用净出库","调出","盘点及调整","期末"];

function renderStockAccounting() {
  const data=state.accounting;
  const month=state.accountingMonth||localDate().slice(0,7);
  const filter=state.accountingFilters||{};
  const rows=accountingRows(data?.rows||[]);
  const categories=[...new Set((data?.rows||[]).map(row=>row.category))].sort();
  const mayClose=(state.session.user.owner||adminPermission("settings")) && month<localDate().slice(0,7);
  return `${hero("库存收发存台账","按库存实际过账时间汇总。入库和领用明细同时保留业务日期。",
    '<button class="button button-secondary" data-action="accounting-back">返回入库记录</button>')}
    <section class="panel"><form class="filters" id="stock-accounting-filter">
      <label>月份<input class="input" name="month" type="month" required value="${escapeHTML(month)}" max="${localDate().slice(0,7)}"></label>
      <label>仓库<select class="select" name="warehouse"><option value="">全部仓库</option>${warehouseOptions(Number(filter.warehouse),"")}</select></label>
      <label>分类<select class="select" name="category"><option value="">全部分类</option>${categories.map(name=>`<option ${name===filter.category?"selected":""}>${escapeHTML(name)}</option>`).join("")}</select></label>
      <label>物品<input class="input" name="q" type="search" placeholder="名称或 SKU" value="${escapeHTML(filter.q||"")}"></label>
      <button class="button button-primary">查询</button>
      <button class="button button-secondary" type="button" data-action="export-accounting" ${data?"":"disabled"}>导出月度台账</button>
      ${data&&mayClose?`<details class="maintenance-menu"><summary>更多操作</summary>
        <button class="button button-secondary button-small" type="button" data-action="accounting-close" data-id="${data.closedAt?"reopen":"close"}">${data.closedAt?"反结账":"结账"}</button>
      </details>`:""}
    </form><p class="muted">${data?(data.closedAt?"已结账 · "+formatTime(data.closedAt):"未结账 · "+rows.length+" 项"):"正在加载"}</p>
    ${data?.journal.some(row=>row.warehouse_id==null)?'<p class="muted">本期存在仓库待确认的历史流水，明细保留在导出文件中。</p>':""}
    <div class="table-wrap"><table><thead><tr>${balanceHead.map(head=>`<th>${head}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(row=>`<tr>${accountingBalanceCells(row).map(value=>`<td>${escapeHTML(value)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      ${data&&!rows.length?'<p class="muted">没有符合筛选条件的物品。</p>':""}</section>`;
}

async function exportStockAccounting() {
  const data=state.accounting;
  if (!data) return;
  const Excel=await loadExcelLibrary();
  const book=new Excel.Workbook();
  const write=(name,headers,rows)=>inventorySheet(book,name,headers,headers.map(()=>18)).addRows(rows);
  const filtered=rows=>rows.filter(row=>!state.accountingFilters?.warehouse || String(row.warehouse_id)===state.accountingFilters.warehouse);
  const balances=accountingRows(data.rows);
  const receipts=filtered(data.receipts);
  const journal=accountingRows(data.journal);
  const amountLine=row=>row.unit_price_cents==null?null:Number(money(row.unit_price_cents*row.quantity));
  write("月度汇总",balanceHead,balances.map(accountingBalanceCells));
  write("入库明细",["单号","类型","仓库","业务日期","录入时间","物品","数量","单位","单价","金额","供应商","经办人","备注","冲销时间","冲销原因"],
    receipts.map(row=>[row.document,row.kind,row.warehouse||"仓库待确认",row.business_date,row.posted_at,row.name,row.quantity,row.unit,
      row.unit_price_cents==null?"未登记":row.unit_price_cents/100,amountLine(row)??"未登记",row.supplier,row.actor,row.note,row.reversed_at,row.reversal_reason]));
  write("领用明细",["单号","领取时间","员工","部门","仓库","物品","数量","单位","状态","记账方式"],
    filtered(data.claims).map(row=>[row.id,row.business_at,row.employee,row.department,row.warehouse||"仓库待确认",row.name,row.quantity,row.unit,
      row.status==="deleted"?"已撤销":"已领取",row.deduct_stock===0?"补录记录":row.deduct_stock===1?"补录出库":"正常出库"]));
  const eventHead=["过账日期","类型","仓库","物品","SKU","数量变动","来源编号","经办人","备注"];
  const eventExport=row=>[row.posting_date,accountingKinds[row.kind],row.warehouse||"仓库待确认",row.name,row.sku,row.delta,row.source_id,row.actor,row.reason];
  write("调拨明细",eventHead,journal.filter(row=>row.kind.startsWith("transfer_")).map(eventExport));
  write("盘点明细",eventHead,journal.filter(row=>row.kind==="adjustment").map(eventExport));
  write("期末库存",["仓库","物品","SKU","单位","期末"],balances.map(row=>[row.warehouse,row.name,row.sku,row.unit,row.end]));
  write("库存流水",eventHead,journal.map(eventExport));
  return writeInventoryWorkbook(book,data.month+"-收发存台账");
}

function intakeItemOptions() {
  return itemPickerOptions(state.data.inventory.filter(item=>Number(item.active??1)===1));
}

function intakeLine(entry,warehouseId) {
  const known=state.data.inventory.find(item=>item.id===entry.itemId);
  const create=entry.create===true;
  const name=known?escapeHTML(known.name):escapeHTML(entry.name||"新物品");
  const item=known||create?`<div class="intake-line-item"><strong>${name}</strong><input type="hidden" value="${known?.id||""}">
    ${known?.sku?`<small class="muted">${escapeHTML(known.sku)}</small>`:""}</div>`:
    `<div class="intake-line-item">${searchPicker("intake-row-"+crypto.randomUUID(),"选择对应物品",intakeItemOptions(),"",entry.name||"请选择","名称或 SKU")}</div>`;
  return `<div class="intake-line" data-stock-line>
    ${item}
    <div class="intake-figure" data-before-stock aria-label="当前库存">—</div>
    <label class="intake-field"><span class="intake-narrow-label">本次入库</span><input class="input" aria-label="${name}入库数量" data-stock-quantity type="number"
      min="1" max="1000000" step="1" inputmode="numeric" value="${escapeHTML(entry.quantity??1)}"></label>
    <div class="intake-figure" data-after-stock aria-label="入库后库存">—</div>
    <label class="intake-price intake-field"><span class="intake-narrow-label">单价</span><input class="input" aria-label="${name}单价" data-stock-price
      type="number" min="0" max="10000000" step=".01" inputmode="decimal" placeholder="选填" value="${escapeHTML(entry.price??"")}"></label>
    <div class="intake-price intake-figure" data-line-amount aria-label="小计">—</div>
    <button class="button button-ghost button-small" data-action="stock-document-remove" aria-label="移除明细">移除</button>
    ${entry.note?`<small class="muted intake-row-note" data-stock-note>${escapeHTML(entry.note)}</small>`:""}
    ${known?"":`<details class="stock-inline-create" ${create?"open":""}><summary>新物品建档</summary>
      <label><input type="checkbox" data-receipt-create ${create?"checked":""}> 随本单创建</label>
      <div class="field-grid"><label class="field">物品名称（含规格）<input class="input" data-new-receipt-name maxlength="120" value="${escapeHTML(entry.name||"")}"></label>
      <label class="field">分类<select class="select" data-new-receipt-class><option value="">请选择</option>${receiptCategoryOptions(warehouseId)}</select></label>
      <label class="field">单位<input class="input" data-new-receipt-unit maxlength="12" placeholder="如 支、包、盒"></label></div></details>`}
  </div>`;
}

function supplementLine() {
  const items=state.data.inventory.filter(item=>Number(item.active??1)===1 && item.employee_visible && item.claim_access!=="paused");
  return `<div class="stock-document-line" data-stock-line>
    ${searchPicker("supplement-item-"+crypto.randomUUID(),"物品",itemPickerOptions(items),"","选择物品","名称或 SKU")}
    <div class="field"><span>领取数量</span><div class="claim-stepper"><button type="button" class="claim-step-minus" data-action="supplement-quantity"
      data-id="-1" aria-label="减少数量">−</button><input data-stock-quantity type="number" min="1" max="1000000" step="1" value="1" inputmode="numeric"
      aria-label="领取数量"><button type="button" class="claim-step-plus" data-action="supplement-quantity" data-id="1" aria-label="增加数量">＋</button></div></div>
    <button class="button button-ghost button-small" data-action="stock-document-remove" aria-label="移除明细">移除</button>
    <small class="muted stock-line-balance" data-row-stock></small>
  </div>`;
}

function receiptPricing(enabled) {
  const form=modalRoot.querySelector(".intake-form");
  form.classList.toggle("show-prices",enabled);
  const toggle=form.querySelector('[data-action="toggle-receipt-prices"]');
  toggle.setAttribute("aria-pressed",String(enabled));
  toggle.textContent=enabled?"收起价格":"填写价格";
}

function appendIntakeItem(itemId) {
  const list=modalRoot.querySelector("#stock-document-lines");
  if (list.children.length>=200) return toast("每单最多 200 项明细");
  const selected=[...list.querySelectorAll('input[type="hidden"]')].find(input=>Number(input.value)===itemId);
  if (selected) {
    selected.closest("[data-stock-line]").querySelector("[data-stock-quantity]").focus();
    return toast("该物品已在明细中，可直接调整数量");
  }
  list.insertAdjacentHTML("beforeend",intakeLine(itemId?{itemId}:{create:true},
    Number(modalRoot.querySelector("#stock-document-warehouse").value)));
  updateStockDocumentTotal();
  list.lastElementChild.querySelector(itemId?"[data-stock-quantity]":"[data-new-receipt-name]").focus();
}

function stockDocumentFields(intake,warehouseId,now) {
  const warehouse=`<label class="field">${intake?"入库仓库":"出库仓库"}<select class="select" id="stock-document-warehouse">${warehouseOptions(warehouseId,"")}</select></label>`;
  if (!intake) return `<div class="field-grid">
    ${warehouse}
    <label class="field">实际领取时间<input class="input" id="stock-document-date" type="datetime-local" value="${now}" max="${now}"></label>
    <div class="supplement-person-field"><label class="field">领用人<input class="input" id="supplement-person-search" type="search" placeholder="搜索姓名或部门"></label>
      <select class="select" id="supplement-person" aria-label="选择领用人" hidden><option value="">请选择员工</option></select></div>
  </div>`;
  return `<div class="field-grid">
    ${warehouse}
    <label class="field">入库日期<input class="input" id="stock-document-date" type="date" value="${now.slice(0,10)}" max="${now.slice(0,10)}"></label>
  </div>`;
}

function receiptSelection() {
  return `<div class="intake-toolbar">
    ${searchPicker("intake-add-item","添加物品",intakeItemOptions(),"","搜索并添加物品","名称或 SKU")}
    <div class="inline-actions">
      <button class="button button-secondary button-small" data-action="stock-document-add">新增物品</button>
      <button class="button button-secondary button-small" data-action="toggle-receipt-prices" aria-pressed="false">填写价格</button>
    </div></div>
    <details class="stock-import-details"><summary>批量入库 · Excel 或粘贴</summary>
      <div class="inline-actions"><button class="button button-secondary button-small" data-action="receipt-template">下载模板</button>
      <label class="field">上传 Excel<input id="receipt-file" type="file" accept=".xlsx"></label></div>
      <label class="field">粘贴 Excel 列<textarea class="input" id="receipt-paste" rows="3" placeholder="物品名称、入库数量、单价（选填）、备注（选填）"></textarea></label>
      <button class="button button-secondary button-small" data-action="receipt-load-lines">载入明细</button>
      <p class="muted" role="status" id="receipt-load-status"></p></details>
    <section class="intake-table" aria-label="入库明细">
      <div class="intake-line intake-head" aria-hidden="true"><strong>物品</strong><span>当前库存</span><span>本次入库</span><span>入库后</span>
        <span class="intake-price">单价</span><span class="intake-price">小计</span><span></span></div>
      <div id="stock-document-lines"></div>
      <p id="intake-empty" class="muted">请选择物品，或从 Excel 载入明细。</p>
    </section>`;
}

function receiptPurchaseDetails() {
  return `<details class="stock-import-details"><summary>采购信息（选填）</summary>
    <div class="field-grid"><label class="field">入库类型<select class="select" id="intake-kind"><option>采购入库</option><option>其他入库</option></select></label>
    <label class="field">供应商<input class="input" id="intake-supplier" maxlength="120"></label></div>
    <label class="field">备注<input class="input" id="stock-document-note" maxlength="500"></label>
    <label class="field">附件（最多 600 KB）<input id="receipt-attachment" type="file" accept=".pdf,.jpg,.jpeg,.png,.xlsx"></label>
  </details>`;
}

function supplementDetails() {
  return `<details class="stock-import-details"><summary>补录说明</summary>
    <label class="field">补录原因<input class="input" id="supplement-reason" maxlength="500" value="忘记扫码"></label>
    <label class="field">备注（选填）<input class="input" id="stock-document-note" maxlength="500"></label>
  </details>
  <div id="supplement-pending" class="stock-import-details" role="status" hidden></div>
  <div hidden id="supplement-mode-panel"><label class="field">核对库存调整后的处理方式<select class="select" id="supplement-mode">
    <option value="">请选择</option><option value="deduct">此前未扣减，补录并出库</option><option value="record">库存已扣减，仅补录记录</option></select></label>
    <p class="muted">如本单只有部分物品已扣减，请拆单补录。</p></div>`;
}

function stockDocumentModal(kind,warehouseId) {
  const intake=kind==="intake";
  modalRoot.stockDocumentAttempt=null;
  const now=new Date(Date.now()+8*3600000).toISOString().slice(0,16);
  const title=intake?"入库登记":"补录领用";
  openModal(`<div class="modal-header"><h2>${title}</h2></div><div class="stock-document ${intake?"intake-form":""}" data-kind="${kind}">
    ${stockDocumentFields(intake,warehouseId,now)}
    ${intake?receiptSelection()+receiptPurchaseDetails():`<div class="form-stack" id="stock-document-lines">${supplementLine()}</div>
      <div class="inline-actions"><button class="button button-secondary button-small" data-action="stock-document-add">＋ 增加物品</button></div>
      ${supplementDetails()}`}
    </div><div class="modal-footer stock-document-footer" data-document-footer>
      <p role="status" class="muted" id="stock-document-total"></p>
      <button class="button button-secondary" data-action="close-modal">取消</button>
      <button class="button button-primary" data-action="stock-document-submit">${intake?"确认入库":"确认补录"}</button>
    </div>`,intake);
  updateStockDocumentTotal();
}

function receiptCategoryOptions(warehouseId) {
  const scope=catalogScopeId(warehouseId);
  return state.data.categories.filter(row=>(row.warehouse_id??1)===scope).map(category=>
    `<optgroup label="${escapeHTML(category.name)}">${state.data.subcategories.filter(row=>row.category_id===category.id)
      .map(row=>`<option value="${row.id}">${escapeHTML(row.name)}</option>`).join("")}</optgroup>`).join("");
}

function updateStockDocumentTotal() {
  const status=modalRoot.querySelector("#stock-document-total");
  if (!status) return;
  const rows=[...modalRoot.querySelectorAll("[data-stock-line]")].filter(row=>row.querySelector("input[type=hidden]").value || row.querySelector("[data-receipt-create]")?.checked);
  const prices=rows.map(row=>row.querySelector("[data-stock-price]")?.value);
  const priced=prices.some(value=>value);
  const amount=rows.reduce((sum,row,index)=>sum+Math.round(Number(prices[index]||0)*100)*Number(row.querySelector("[data-stock-quantity]").value||0),0);
  const units=new Map();
  const inventory=new Map(state.data.inventory.map(item=>[item.id,item]));
  const warehouseId=Number(modalRoot.querySelector("#stock-document-warehouse").value);
  const balances=new Map((state.data.inventoryWarehouseBalances||[]).filter(row=>row.warehouse_id===warehouseId).map(row=>[row.item_id,row]));
  for (const row of modalRoot.querySelectorAll("[data-stock-line]")) {
    const itemId=Number(row.querySelector("input[type=hidden]").value);
    const balance=balances.get(itemId);
    const stock=row.querySelector("[data-row-stock]");
    if (stock) stock.textContent=itemId&&balance?`当前库存 ${balance.quantity} ${inventory.get(itemId)?.unit||""}`:"";
    const before=row.querySelector("[data-before-stock]");
    if (!before) continue;
    const quantity=row.querySelector("[data-stock-quantity]");
    const price=row.querySelector("[data-stock-price]");
    const created=row.querySelector("[data-receipt-create]")?.checked;
    const current=itemId&&!created?balance?.quantity??0:created?0:null;
    const unit=inventory.get(itemId)?.unit||row.querySelector("[data-new-receipt-unit]")?.value.trim()||"";
    before.textContent=current==null?"—":`${current} ${unit}`.trim();
    row.querySelector("[data-after-stock]").textContent=current==null||!quantity.value||!quantity.checkValidity()
      ?"—":`${current+Number(quantity.value)} ${unit}`.trim();
    row.querySelector("[data-line-amount]").textContent=price.value&&price.checkValidity()&&quantity.value&&quantity.checkValidity()
      ?"¥"+money(Math.round(Number(price.value)*100)*Number(quantity.value)):"—";
  }
  for (const row of rows) {
    const selected=inventory.get(Number(row.querySelector("input[type=hidden]").value));
    const unit=selected?.unit || row.querySelector("[data-new-receipt-unit]")?.value.trim() || "个";
    const quantity=Number(row.querySelector("[data-stock-quantity]").value)||0;
    units.set(unit,(units.get(unit)||0)+quantity);
  }
  const summary=[...units].map(([unit,quantity])=>quantity+" "+unit).join("、");
  status.textContent=`已选 ${rows.length} 种物品`+(summary?" · "+summary:"")+
    (priced?` · 已登记金额 ¥${money(amount)}`+(prices.every(Boolean)?"":"（部分单价未填）"):"");
  const empty=modalRoot.querySelector("#intake-empty");
  if (empty) empty.hidden=Boolean(modalRoot.querySelector("[data-stock-line]"));
}

async function loadReceiptLines() {
  const file=modalRoot.querySelector("#receipt-file").files[0];
  const pasted=modalRoot.querySelector("#receipt-paste").value.trim();
  let records;
  if (file) {
    if (file.size>3*1024*1024) throw Error("Excel 文件超过 3 MB");
    const Excel=await loadExcelLibrary();
    const book=new Excel.Workbook();
    await book.xlsx.load(await file.arrayBuffer());
    records=[];
    book.worksheets[0]?.eachRow((row,line)=>records.push({cells:[1,2,3,4].map(column=>row.getCell(column).text),line}));
  } else records=pasted.split(/\r?\n/).map((line,index)=>({cells:line.split(/\t|[，,]/),line:index+1}));
  if (records.length && /^(物品名称|物品|名称)$/.test(records[0].cells[0].trim())) {
    if (records[0].cells[1]?.trim()!=="入库数量") throw Error("表头请使用「入库数量」。盘点表请在「更新库存」导入。");
    records.shift();
  } else if (file) throw Error("Excel 首行请填写「物品名称」「入库数量」");
  records=records.filter(({cells})=>cells.some(cell=>cell.trim()));
  if (!records.length || records.length>200) throw Error("请填写 1 至 200 行入库明细");
  const warehouseId=Number(modalRoot.querySelector("#stock-document-warehouse").value);
  const items=state.data.inventory.filter(item=>item.active!==0);
  const normalize=value=>normalizeSearch(value).replace(/\s+/g,"");
  const lines=records.map(({cells:[rawName="",quantity="",price="",note=""],line})=>{
    const name=rawName.trim();
    if (!name || !/^\d+$/.test(quantity.trim()) || Number(quantity)<1) throw Error(`第 ${line} 行请填写物品和正整数入库数量`);
    const sku=items.filter(item=>item.sku&&normalize(item.sku)===normalize(name));
    const names=items.filter(item=>normalize(item.name)===normalize(name));
    const scope=names.filter(item=>item.warehouse_id===warehouseId);
    const matches=sku.length?sku:scope.length?scope:names;
    return {name,itemId:matches.length===1?matches[0].id:null,quantity,price:price.trim(),note:note.trim(),line};
  });
  const list=modalRoot.querySelector("#stock-document-lines");
  if (list.children.length &&
    !window.confirm("载入表格会替换当前入库明细，是否继续？")) return;
  list.innerHTML=lines.map(line=>intakeLine(line,warehouseId)).join("");
  const missing=lines.filter(row=>!row.itemId).length;
  modalRoot.querySelector("#receipt-load-status").textContent=`已载入 ${lines.length} 行`+(missing?`，其中 ${missing} 行需选择物品。`:"，请核对数量后确认入库。");
  if (lines.some(line=>line.price!=="")) receiptPricing(true);
  updateStockDocumentTotal();
}

function renderIntakeHistory() {
  const filters=state.receiptFilters||{};
  const data=state.intakeHistory||{rows:[],total:0,page:1,pages:1};
  const receipts=new Map();
  for (const row of data.rows) {
    if (!receipts.has(row.document)) receipts.set(row.document,[]);
    receipts.get(row.document).push(row);
  }
  return `${hero("入库记录","查询采购、补货、调拨和历史入库记录。",'<button class="button button-primary" data-action="manual-intake">入库登记</button><button class="button button-secondary" data-action="open-accounting">库存台账</button><button class="button button-secondary" data-action="receipt-view-close">返回补货与调拨</button>')}
    <section class="panel"><form class="filters" id="intake-history-filters">
      <label>仓库<select class="select" name="warehouse"><option value="">全部仓库</option>${warehouseOptions(Number(filters.warehouse)||null,"")}<option value="unknown" ${filters.warehouse==="unknown"?"selected":""}>历史导入 · 仓库待确认</option></select></label>
      <label>开始<input class="input" type="date" name="from" value="${escapeHTML(filters.from||"")}"></label>
      <label>结束<input class="input" type="date" name="to" value="${escapeHTML(filters.to||"")}"></label>
      <label>类型<select class="select" name="kind"><option value="">全部类型</option>${["采购入库","其他入库","补货入库","调拨入库","手动入库","历史导入"].map(kind=>`<option ${kind===filters.kind?"selected":""}>${kind}</option>`).join("")}</select></label>
      <label>金额<select class="select" name="amount"><option value="">全部</option><option value="missing" ${filters.amount==="missing"?"selected":""}>单价待登记</option><option value="entered" ${filters.amount==="entered"?"selected":""}>已登记单价</option></select></label>
      <label>关键词<input class="input" type="search" name="q" value="${escapeHTML(filters.q||"")}" placeholder="单号、物品、SKU 或操作人"></label>
      <button class="button button-primary">查询</button><button type="button" class="button button-secondary" data-action="export-intake-history" ${data.total?"":"disabled"}>导出查询结果</button>
    </form><p class="muted">${filters.document?`单据 ${escapeHTML(filters.document)} · <button class="button button-ghost button-small" data-action="clear-receipt-document">显示全部</button>`:""} 共 ${data.total} 张入库单</p>
    <div class="table-wrap"><table><thead><tr><th>单号</th><th>类型</th><th>仓库</th><th>物品明细</th><th>经办人</th><th>业务日期</th><th>状态</th></tr></thead><tbody>
    ${[...receipts.values()].map(lines=>{
      const row=lines[0];
      const detail=line=>`${escapeHTML(line.item_name)} · +${line.quantity} ${escapeHTML(line.unit)}
        ${line.before_stock==null?"":` · ${line.before_stock} → ${line.after_stock}`} · 单价 ${money(line.unit_price_cents)}
        ${line.unit_price_cents==null?"":` · 金额 ¥${money(line.quantity*line.unit_price_cents)}`}
        ${line.reversible&&!line.reversed_at?`<button class="button button-ghost button-small" data-action="edit-receipt-price" data-id="${line.id}">${line.unit_price_cents==null?"补填单价":"改单价"}</button>`:""}`;
      return `<tr><td>${escapeHTML(row.document)}</td><td>${escapeHTML(row.kind)}</td><td>${escapeHTML(row.warehouse_id==null?"仓库待确认":row.warehouse_name||"仓库 #"+row.warehouse_id)}</td>
        <td><details ${filters.document===row.document?"open":""}><summary>${lines.length} 项物品 · ${lines.every(line=>line.unit_price_cents!=null)?"¥"+money(lines.reduce((sum,line)=>sum+line.quantity*line.unit_price_cents,0)):"金额待登记"}</summary>
          <ul>${lines.map(line=>`<li>${detail(line)}${line.receipt_note?` · ${escapeHTML(line.receipt_note)}`:""}</li>`).join("")}</ul>
          ${row.supplier?`<p>供应商　${escapeHTML(row.supplier)}</p>`:""}${row.note?`<p>${escapeHTML(row.note)}</p>`:""}
          <p class="muted">登记时间 ${formatTime(row.updated_at)}</p>
          <div class="inline-actions">
          ${row.attachment_name?`<button class="button button-secondary button-small" data-action="download-receipt-attachment" data-id="${row.id}">${escapeHTML(row.attachment_name)}</button>`:""}
          ${row.reversible&&!row.reversed_at?`<button class="button button-ghost button-small action-danger" data-action="reverse-intake" data-id="${row.id}" data-document="${escapeHTML(row.document)}">冲销整单</button>`:""}
          </div></details></td>
        <td>${escapeHTML(row.completed_by_name||"—")}</td><td>${escapeHTML(row.business_date||"—")}</td><td>${row.reversed_at?
          `<span class="badge badge-neutral" title="${escapeHTML(row.reversal_reason)}">已冲销</span>`:"已入库"}</td></tr>`;
    }).join("")}</tbody></table></div>
    ${data.rows.length?"":'<p class="muted">暂无符合条件的入库记录</p>'}${reviewPager(data,"intake-history-page")}</section>`;
}

function officeHasTransferSources() {
  return replenishmentWarehouseId()===1 && state.data.warehouses.some(warehouse=>warehouse.id!==1);
}

function renderReplenishment() {
  if (state.receiptsView) return renderIntakeHistory();
  const warehouseId=replenishmentWarehouseId();
  const rows=replenishmentRows();
  const selected=rows.filter(row=>state.replenishmentSelection?.has(row.id)).length;
  const picker=`<label>目标仓库 <select class="select" id="replenishment-target" aria-label="目标仓库">${warehouseOptions(warehouseId,"")}</select></label><button class="button button-secondary" data-action="manual-intake">入库登记</button><button class="button button-secondary" data-action="receipt-view-open">入库记录</button>`;
  const intake=`<button class="button button-blue" data-action="complete-all" ${selected?"":"disabled"}>入库已选（${selected}）</button>`;
  const exports=operationExportButton("replenishment-advice","导出补货建议",rows.length)+
    operationExportButton("replenishment-detail","导出补货明细",rows.length);
  if (officeHasTransferSources()) return `${hero("补货管理","处理行政办公室的调拨需求。",picker)}
    ${renderOfficeTransferQueue()}${warehouseTransferHistory()}
    ${rows.length?`<details class="panel overview-panel" ${state.replenishmentItem?"open":""}><summary>办公室已有补货单（${rows.length}）</summary>
      <div class="filters">${exports}${intake}</div>${replenishmentTable(rows)}</details>`:""}`;
  const actions=`${picker}<button class="button button-secondary" data-action="generate-replenishment">生成补货建议</button>${intake}`;
  const receipts=replenishmentReceiptRows();
  return `${hero("补货管理","确认仓库的补货、入库数量。",actions)}
    <section class="panel"><div class="panel-header"><h2 class="panel-title">补货清单 <small>${rows.length} 项</small></h2>
    <div class="inline-actions">${exports}${state.replenishmentItem?'<button class="button button-secondary" data-nav="replenishment">显示全部待办</button>':""}</div></div>${replenishmentTable(rows)}</section>
    <section class="panel overview-panel"><div class="panel-header"><h2>最近入库</h2>
    ${operationExportButton("replenishment-receipts","导出入库记录",receipts.length)}</div>${receiptTable(receipts)}</section>`;
}

function replenishmentReceiptRows() {
  const warehouseId=replenishmentWarehouseId();
  return (state.receipts||[]).filter(row=>row.warehouse_id===warehouseId &&
    (!state.replenishmentItem || row.item_id===state.replenishmentItem));
}

function replenishmentRows() {
  const warehouseId=replenishmentWarehouseId();
  return state.data.replenishments.filter(row=>(row.target_warehouse_id??1)===warehouseId &&
    (!state.replenishmentItem||row.item_id===state.replenishmentItem));
}

function syncReplenishmentSelection() {
  const all=app.querySelector("#replenishment-select-all");
  if (!all) return;
  const boxes=[...app.querySelectorAll("[data-replenishment-select]")];
  const count=boxes.filter(box=>box.checked).length;
  all.checked=count===boxes.length;
  all.indeterminate=count>0 && count<boxes.length;
  const button=app.querySelector('[data-action="complete-all"]');
  button.disabled=count===0;
  button.textContent=`入库已选（${count}）`;
}

async function generateReplenishment(itemId,warehouseId) {
  if (state.data.referenceOnly) return toast("原表预览仅供查看");
  let generated;
  if (state.data.user.source==="preview") {
    const pending=new Set(state.data.replenishments.map(row=>row.item_id));
    const added=demoReplenishments().filter(row=>(!itemId||row.item_id===itemId) && !pending.has(row.item_id));
    state.data.replenishments.push(...added.map(row=>({...row,target_warehouse_id:warehouseId})));
    generated=added.length;
  } else {
    const result=await api("/api/replenishments/generate",{method:"POST",body:JSON.stringify({itemId,warehouseId})});
    generated=result.generated;
    await refresh();
  }
  state.view="replenishment";
  state.replenishmentItem=itemId||0;
  state.replenishmentTarget=warehouseId;
  closeModal();
  render();
  await loadReplenishmentData();
  return toast(generated?"已生成 "+generated+" 张补货单":"没有需要新增的补货单");
}

function qrTarget(category) {
  const params = new URLSearchParams(location.search);
  const corpId = params.get("corpid") || params.get("corpId") || "";
  const url = new URL(location.origin);
  if (corpId) url.searchParams.set("corpid", corpId);
  if (state.regional) url.searchParams.set("region",state.regional.region);
  url.searchParams.set("category", category);
  return url.toString();
}

function renderQrCodes() {
  const corpId = new URLSearchParams(location.search).get("corpid") || new URLSearchParams(location.search).get("corpId");
  const items = new Map(state.data.inventory.map((item)=>[item.id,item.name]));
  const categories = new Map(state.data.categories.map((row)=>[row.code,row.name]));
  const entries = qrEntries();
  const deleted = (state.claimQrs || []).filter((row)=>row.deleted);
  const deletedName = (row)=>row.name === row.code ? categories.get(row.code) || (row.code==="welcome-kit" ? "入职工具包" : row.name) : row.name;
  return `<div class="overview"><header class="overview-header qr-page-header"><h1>领用二维码</h1><button class="button button-primary" data-action="qr-edit">添加二维码</button></header>
    ${!corpId ? `<p class="muted">${state.data.referenceOnly ? "本地预览可查看扫码表单。正式二维码请从钉钉工作台生成。" : "请从钉钉工作台打开本页，生成可用于员工登录的二维码。"}</p>` : ""}
    ${deleted.length ? `<details class="panel qr-recycle" ${state.qrRecycleOpen?"open":""}><summary>已删除的二维码（${deleted.length}）</summary>${deleted.map((row)=>`<div class="qr-recycle-row"><span>${escapeHTML(deletedName(row))}</span>${row.category_archived?'<small class="muted">大类已删除</small>':`<button class="button button-secondary button-small" data-action="qr-restore" data-id="${escapeHTML(row.code)}">恢复</button>`}</div>`).join("")}</details>` : ""}
    ${entries.length ? `<section class="qr-grid">${entries.map((row)=>{
      const names = (row.itemIds || []).map((id)=>items.get(id)).filter(Boolean);
      const description = row.target==="custom-items" ? `${row.code==="welcome-kit"?"工具包":"可选"} ${(row.itemIds || []).length} 种 · ${names.slice(0,3).join("、")}${names.length>3?"等":""}` :
        row.target==="welcome-kit" ? "入职工具包 · 笔、纸巾、笔记本" : "分类领用 · " + (categories.get(row.target) || "已关闭");
      const categoryClosed=state.data.categories.some(category=>(category.code===row.code || category.code===row.target) && !category.employee_visible);
      return qrCard(row,description+(categoryClosed?" · 员工领用未开放":""));
    }).join("")}</section>` : empty("scan","暂无领用二维码","可为指定物品、分类或入职工具包添加二维码")}</div>`;
}

function qrCard(row, description) {
  const {code,name}=row;
  const warehouse=state.data.warehouses?.find((entry)=>entry.id===(row.warehouse_id??1));
  return `<article class="panel qr-card qr-managed"><div class="qr-card-head"><div><h3>${escapeHTML(name)}</h3><p>${escapeHTML(description)}</p><p>${escapeHTML(warehouse?.name || "默认仓库")}</p></div></div>
    <div class="qr-actions"><details class="qr-preview"><summary>查看二维码</summary><img id="qr-${escapeHTML(code)}" alt="${escapeHTML(name)}二维码" width="152" height="152"></details><button class="button button-primary button-small" data-action="download-qr" data-category="${escapeHTML(code)}" data-title="${escapeHTML(name)}">下载</button><button class="button button-secondary button-small" data-action="copy-qr" data-category="${escapeHTML(code)}">复制链接</button><button class="button button-ghost button-small" data-action="qr-edit" data-id="${escapeHTML(code)}">编辑</button><details class="maintenance-menu"><summary>更多</summary><button class="button button-ghost button-small action-danger" data-action="qr-delete" data-id="${escapeHTML(code)}">删除二维码</button></details></div>
  </article>`;
}

const accessLabels={inventory:"库存、仓库与二维码",claims:"领用记录与统计",claim_supplement:"手动补录领用",review:"申领确认",settings:"管理员设置",toolkit_proxy:"入职工具包代领"};
const desktopStatus={pending:"待确认",approved:"已确认",rejected:"已拒绝"};
const reviewNotice={pending:"待通知",sending:"发送中",sent:"已发送",simulated:"已生成模拟通知",
  failed:"发送失败",partial:"部分送达",not_configured:"机器人未配置",no_recipients:"未设置通知接收人"};

async function loadMemberAccess(polling=false) {
  const authorized=!(state.memberShowAll||state.memberQuery||state.memberDepartment||state.missingHireDate);
  const params=new URLSearchParams({q:state.memberQuery||"",department:state.memberDepartment||"",page:state.memberPage||1,missingHireDate:state.missingHireDate?"1":"",authorized:authorized?"1":""});
  const request=state.memberAccessRequest={};
  const result=await api("/api/member-access?"+params);
  if (request!==state.memberAccessRequest) return;
  const previous=state.companyDirectory;
  state.memberAccess=result.rows;
  state.companyDirectory=result.directory;
  state.memberDepartments=result.departments;
  state.memberTotal=result.total;
  state.memberPage=result.page;
  state.memberPageSize=result.size;
  if (state.view!=="settings") return;
  if (!polling || previous?.state!==result.directory.state || previous?.syncedAt!==result.directory.syncedAt) render();
  if (result.directory.state==="idle" && !state.directoryInitialAttempt) {
    state.directoryInitialAttempt=true;
    await startDirectorySync();
  } else if (result.directory.state==="syncing") {
    clearTimeout(state.directoryTimer);
    state.directoryTimer=setTimeout(()=>{
      if (state.view==="settings") loadMemberAccess(true).catch(error=>toast(error.message));
    },2500);
  }
}

async function startDirectorySync() {
  if (state.directoryStarting) return;
  state.directoryStarting=true;
  try {
    await api("/api/member-access",{method:"POST",body:JSON.stringify({action:"sync"})});
    await loadMemberAccess();
  } catch(error) {
    state.companyDirectory={...state.companyDirectory,state:"error",error:error.message};
    if (state.view==="settings") render();
  } finally {
    state.directoryStarting=false;
  }
}

function renderMemberAccess() {
  if (!state.memberAccess) return hero("管理员设置","正在加载公司成员权限…");
  const rows=state.memberAccess;
  const directory=state.companyDirectory;
  const demoRegion=state.regional && state.regional.demo!==false;
  const syncCopy=demoRegion ? `${state.regional.name} · 演示通讯录` : directory.state==="syncing" ? "正在同步钉钉组织架构，完成后会自动更新。" :
    directory.state==="error" ? directory.error :
    directory.syncedAt ? (directory.wholeCompany?"全公司通讯录":"钉钉授权范围内的通讯录") + " · " + directory.memberCount + " 人 · 更新于 " + formatTime(directory.syncedAt) :
    "通讯录同步前，列表暂时显示登录过领物台的成员。";
  const page=state.memberPage||1;
  const pages=Math.max(1,Math.ceil(state.memberTotal/(state.memberPageSize||30)));
  return `<div class="overview"><header class="overview-header"><h1>管理员设置</h1>
    ${demoRegion?"":`<button class="button button-secondary" data-action="member-directory-sync" ${directory.state==="syncing"?"disabled":""}>${directory.state==="syncing"?"同步中":"同步钉钉通讯录"}</button>`}</header>
    <section class="panel"><div class="panel-header"><h2>公司成员权限 <small>${state.memberTotal} 人</small></h2>
      <label><input type="checkbox" id="member-show-all" ${state.memberShowAll?"checked":""}> 显示全部成员</label></div>
      <p class="muted member-settings-hint" role="status">${escapeHTML(syncCopy)}${directory.state==="error"&&directory.syncedAt?" · 保留上次同步结果":""}</p>
      ${directory.missingHireDates?`<button class="button button-secondary button-small" data-action="member-hire-missing" aria-pressed="${Boolean(state.missingHireDate)}">${state.missingHireDate?"返回全部成员":`查看缺入职日期的 ${directory.missingHireDates} 人`}</button>`:""}
      <form id="member-access-search" class="directory-filters">
        <select class="input" name="department" id="member-department" aria-label="按组织架构筛选"><option value="">全部组织架构</option>
          ${(state.memberDepartments||[]).map(row=>`<option value="${escapeHTML(row.id)}" ${row.id===state.memberDepartment?"selected":""}>${"　".repeat(row.depth)}${escapeHTML(row.name)}</option>`).join("")}
        </select>
        <input class="input" type="search" name="q" aria-label="搜索公司成员" placeholder="输入姓名、部门或钉钉 UserID" value="${escapeHTML(state.memberDraft??state.memberQuery??"")}"><button class="button button-primary">搜索</button>
      </form>
      <div class="table-wrap mobile-members"><table><thead><tr><th>成员</th><th>权限</th><th>申领通知</th><th>操作</th></tr></thead><tbody>
      ${rows.map(row=>`<tr><td><strong>${escapeHTML(row.name)}</strong><small>${escapeHTML(row.department_name||"")}${!row.hired_at?" · 入职日期缺失":""}</small></td>
        <td>${row.permissions.map(scope=>escapeHTML(accessLabels[scope])).join(" · ")||"普通员工"}</td><td>${row.notify_review?"接收":"—"}</td>
        <td>${row.protected?"受保护":`<button class="button button-secondary button-small" data-action="member-edit" data-id="${escapeHTML(row.user_id)}">设置权限</button>`}</td></tr>`).join("")}
      </tbody></table></div>${rows.length?"":empty("users","暂无匹配成员","请核对姓名或选择其他部门")}
      ${pages>1?`<div class="report-pages"><button class="button button-secondary" data-action="member-page" data-page="${page-1}" ${page<=1?"disabled":""}>上一页</button>
        <span>${page} / ${pages}</span><button class="button button-secondary" data-action="member-page" data-page="${page+1}" ${page>=pages?"disabled":""}>下一页</button></div>`:""}
    </section></div>`;
}

function memberAccessModal(row) {
  openModal(`<div class="modal-header"><div><h2>设置成员权限</h2><p>${escapeHTML(row.name)} · ${escapeHTML(row.department_name||"")}</p></div></div>
    <div class="member-access-options">${Object.entries(accessLabels).map(([scope,label])=>`<label><input type="checkbox" data-member-permission="${scope}" ${row.permissions.includes(scope)?"checked":""}>${label}</label>`).join("")}
    <label><input type="checkbox" id="member-notify" ${row.notify_review?"checked":""} ${row.permissions.includes("review")?"":"disabled"}>接收申领通知</label>
    <p class="muted">全部取消后，该成员按普通员工使用领物台。</p></div>
    <div class="modal-footer"><button class="button button-secondary" data-action="close-modal">取消</button>
    <button class="button button-primary" data-action="member-save" data-id="${escapeHTML(row.user_id)}">保存权限</button></div>`);
}

async function loadDesktopApprovals() {
  const request=state.approvalRequest={};
  const scope=adminPermission("review")?{}:{scope:"mine"};
  const listing=await api("/api/desktop-claims?"+new URLSearchParams({...(state.approvalFilters||{status:"pending"}),...scope,page:state.approvalPage||1}));
  if (state.approvalRequest!==request) return;
  state.approvalListing=listing;
  state.desktopApprovals=listing.rows;
  state.approvalPage=listing.page;
  if (state.view==="approvals") render();
}

async function checkPendingApprovals(initial=false) {
  if (state.data?.user?.role!=="admin" || document.hidden || (state.view==="approvals" && state.approvalFilters?.id)) return;
  try {
    const last=state.lastApprovalAlert||0;
    const scope=adminPermission("review")?"":"&scope=mine";
    const {total,latest:highest,pending}=await api("/api/desktop-claims?after="+last+scope);
    state.pendingApprovalCount=pending;
    const badge=document.querySelector("#approval-nav-count");
    if (badge) { badge.textContent=pending||""; badge.hidden=!pending; }
    if (initial && !highest) return;
    if (highest<=last || modalRoot.firstElementChild) return;
    state.lastApprovalAlert=highest;
    if (state.view==="warehouse") await loadWarehouseData();
  if (state.view==="qrcodes") { state.claimQrs=(await api("/api/claim-qrs")).rows; render(); }
  if (state.view==="approvals") await loadDesktopApprovals();
    openModal(`<div class="modal-header"><h2>有新的申领待确认</h2></div>
      <p>${total} 笔申请待处理，确认后才会扣减库存。</p>
      <div class="modal-footer"><button class="button button-secondary" data-action="close-modal">稍后</button>
      <button class="button button-primary" data-action="open-approval-queue">查看申请</button></div>`);
  } catch {}
}

function desktopRequestCard(row,admin=false) {
  const pending=row.status==="pending";
  const pickup=[row.warehouse_name,row.warehouse_address].filter(Boolean).join(" · ");
  return `<article class="admin-request-card"><div class="panel-header"><div><h3>${escapeHTML(row.category_name)} · 申请 #${row.id}</h3>
    <small>${admin?escapeHTML(row.toolkit_batch_key ? `${row.toolkit_proxy_name}代领 · ${row.toolkit_batch_count} 人` : row.user_name+" · "+row.department_name)+" · ":""}${formatTime(row.created_at)}</small></div>
    <span class="badge ${pending?"badge-warning":row.status==="approved"?"badge-success":"badge-danger"}">${row.cancelled_at?"已撤回":desktopStatus[row.status]}</span></div>
    <div class="approval-pickup">${icon("boxes","icon-sm")}<span>${escapeHTML(pickup)}</span></div>
    ${admin&&row.toolkit_members?`<p>领取人 · ${escapeHTML(row.toolkit_members)}</p>`:""}
    <ul>${row.items.map(item=>`<li><span>${escapeHTML(item.name)}</span><strong>${item.quantity} ${escapeHTML(item.unit||"")}</strong></li>`).join("")}</ul>
    ${row.note?`<p class="muted">用途 ${escapeHTML(row.note)}</p>`:""}${row.review_note?`<p class="muted">处理说明 ${escapeHTML(row.review_note)}</p>`:""}
    ${pending&&row.hold_until?`<p class="muted">${new Date(row.hold_until.replace(" ","T")+"Z")>new Date()?"库存预占至 "+formatTime(row.hold_until):"预占已到期，确认时会重新校验库存"}</p>`:""}
    ${admin?`<p class="muted">机器人通知 · ${reviewNotice[row.notice_status]||"待通知"}${row.notified_count?" · 已受理 "+row.notified_count+" 人":""}${row.notice_failed_count?" · 失败 "+row.notice_failed_count+" 人":""}</p>`:""}
    ${admin&&(row.todo_open_count||row.todo_retry_count)?`<p class="muted">钉钉待办${row.todo_open_count?" · 已创建 "+row.todo_open_count+" 人":""}${row.todo_retry_count?" · 重试中 "+row.todo_retry_count+" 人":""}</p>`:""}
    ${admin&&row.self_request?'<p class="muted">本人申领</p>':""}
    ${admin&&row.can_review?`<div class="inline-actions">
      ${["sent","simulated"].includes(row.notice_status)?"":`<button class="button button-secondary button-small" data-action="review-notify" data-id="${row.id}">再试通知</button>`}
      <button class="button button-secondary button-small" data-action="review-reject" data-id="${row.id}">拒绝</button>
      <button class="button button-primary button-small" data-action="review-approve" data-id="${row.id}">确认领用</button>
      ${row.bulk_allowed&&adminPermission("review")?`<label><input type="checkbox" data-review-select value="${row.id}">加入批量</label>`:""}
    </div>`:!admin&&pending&&!row.toolkit_batch_key?`<button class="button button-secondary button-small" data-action="withdraw-review" data-id="${row.id}">撤回申请</button>`:""}</article>`;
}

function renderDesktopApprovals() {
  const rows=state.desktopApprovals||[];
  const pending=rows.filter(row=>row.status==="pending");
  const processed=rows.filter(row=>row.status!=="pending");
  const filters=state.approvalFilters||{status:"pending"};
  const listing=state.approvalListing||{total:0,page:1,pages:1};
  return `<div class="overview"><header class="overview-header"><div><h1>申领确认</h1>${!adminPermission("review")?'<p class="muted">本人申领</p>':""}</div>
    <div class="inline-actions">${filters.id?'<button class="button button-secondary" data-action="review-reset">查看申领列表</button>':""}
      <button class="button button-secondary" data-action="review-refresh">刷新</button></div></header>
    <form id="approval-filters" class="filters report-filters">
      <input class="input" type="search" name="q" aria-label="搜索申领" placeholder="单号、申请人、部门或物品" value="${escapeHTML(filters.q||"")}">
      <select class="select" name="status" aria-label="审批状态"><option value="">全部状态</option>
        <option value="pending" ${filters.status==="pending"?"selected":""}>待确认</option><option value="processed" ${filters.status==="processed"?"selected":""}>已处理</option></select>
      <select class="select" name="warehouse" aria-label="出库仓库"><option value="">全部仓库</option>
        ${state.data.warehouses.map(w=>`<option value="${w.id}" ${String(w.id)===filters.warehouse?"selected":""}>${escapeHTML(w.name)}</option>`).join("")}</select>
      <select class="select" name="kind" aria-label="申领类型"><option value="">全部类型</option>
        <option value="kit" ${filters.kind==="kit"?"selected":""}>入职工具包</option><option value="ordinary" ${filters.kind==="ordinary"?"selected":""}>其他申领</option></select>
      <select class="select" name="wait" aria-label="等待时长"><option value="">不限时长</option>
        <option value="2" ${filters.wait==="2"?"selected":""}>等待 2 小时以上</option><option value="24" ${filters.wait==="24"?"selected":""}>等待 24 小时以上</option></select>
      <button class="button button-secondary" type="submit">查询</button>
    </form>
    <div class="inline-actions"><span class="muted">共 ${listing.total} 笔</span>
    ${adminPermission("review")&&pending.some(row=>row.bulk_allowed&&row.can_review)?'<button class="button button-primary button-small" data-action="review-batch">批量确认已勾选</button>':""}</div>
    ${rows.length?`<div class="admin-request-grid">${pending.map(row=>desktopRequestCard(row,true)).join("")}</div>
      ${!pending.length?'<p class="muted">目前没有待确认的申领。</p>':""}
      ${processed.length?`<details class="panel processed-claims" ${filters.status==="processed"||filters.id?"open":""}><summary>已处理（${processed.length}）</summary>
        <div class="admin-request-grid">${processed.map(row=>desktopRequestCard(row,true)).join("")}</div></details>`:""}`
      :empty("clipboard","暂无申领申请","员工提交后会在这里显示")}${reviewPager(listing,"review-page")}</div>`;
}

function reviewPager({page,pages},action) {
  if (pages<=1) return "";
  return `<div class="report-pages"><button class="button button-secondary" data-action="${action}" data-page="${page-1}" ${page===1?"disabled":""}>上一页</button>
    <span>第 ${page} / ${pages} 页</span><button class="button button-secondary" data-action="${action}" data-page="${page+1}" ${page===pages?"disabled":""}>下一页</button></div>`;
}

function employeeClaimTabs(current) {
  const tabs=[["pending","待确认"],["completed","已出库"],["closed","已拒绝／撤回"]];
  return `<nav class="filters employee-claim-tabs" aria-label="我的领用状态">
    ${tabs.map(([key,label])=>`<button type="button" class="button ${key===current?"button-primary":"button-secondary"}"
    data-action="employee-claim-tab" data-status="${key}" aria-pressed="${key===current}">${label}</button>`).join("")}</nav>`;
}

function personalClaimPath(path,params={}) {
  const query=new URLSearchParams(params);
  if (state.regional) query.set("region",state.personalClaimRegion||state.regional.region);
  return path+"?"+query;
}

async function personalClaimRegionPicker() {
  if (!state.regional) return "";
  const choices=await api("/__regional/history-regions");
  const active=state.personalClaimRegion||state.regional.region;
  return `<label class="field">领取地区<select id="personal-claim-region" class="select">
    ${choices.map(({id,name})=>`<option value="${escapeHTML(id)}" ${id===active?"selected":""}>${escapeHTML(name)}</option>`).join("")}
  </select></label>`;
}

async function desktopRequestHistory(page=1,status="pending") {
  const request=state.employeeHistoryRequest={};
  state.employeeRequestStatus=status;
  const [listing,picker]=await Promise.all([
    api(personalClaimPath("/api/desktop-claims",{scope:"mine",page,status})),
    personalClaimRegionPicker(),
  ]);
  if (state.employeeHistoryRequest!==request) return;
  const {rows}=listing;
  openModal(`<div class="modal-header"><h2>我的领用</h2><button class="modal-close" data-action="close-modal" aria-label="关闭">${icon("x","icon-sm")}</button></div>
    ${picker}${employeeClaimTabs(status)}<div class="admin-request-grid">${rows.length?rows.map(row=>desktopRequestCard(row)).join(""):empty("clipboard",status==="pending"?"没有待确认的申请":"没有已拒绝或撤回的申请","")}</div>${reviewPager(listing,"my-review-page")}`);
}

function showSubmittedClaim(id) {
  state.personalClaimRegion=state.regional?.region;
  if (state.claimWarehouse?.category==="welcome-kit" || state.claimWarehouse?.qrCode==="welcome-kit") {
    state.data.kitPending=true;
    render();
  }
  openModal(`<div class="modal-header"><h2>申请已提交</h2></div><p>申请 #${id}，管理员确认后才会出库。</p>
    <div class="modal-footer"><button class="button button-secondary" data-action="desktop-history">查看申请</button>
    <button class="button button-primary" data-action="close-modal">完成</button></div>`);
}

function renderQrCanvases() {
  if (typeof window.qrcode !== "function") return toast("二维码组件加载失败，请重新打开应用");
  for (const {code:category} of qrEntries()) {
    const image = document.getElementById("qr-" + category);
    if (image) { const code=window.qrcode(0,"M"); code.addData(qrTarget(category)); code.make(); image.src=code.createDataURL(6,8); }
  }
}

function replenishmentWarehouseSelect(row) {
  const selected=state.replenishmentWarehouses?.get(row.id)??row.target_warehouse_id??1;
  const warehouses=state.data.warehouses||[];
  const hasSelected=warehouses.some(warehouse=>warehouse.id===selected);
  const options=warehouses.map(warehouse=>`<option value="${warehouse.id}" ${warehouse.id===selected?"selected":""}>${escapeHTML([warehouse.name,warehouse.address].filter(Boolean).join(" · "))}</option>`).join("");
  const name=warehouses.find(warehouse=>warehouse.id===selected)?.name||"请选择仓库";
  return `<details class="replenish-warehouse"><summary>入库：<span data-replenishment-warehouse-name>${escapeHTML(name)}</span></summary><select class="input replenish-location-select" aria-label="${escapeHTML(row.item_name)}的入库仓库" data-replenishment-warehouse="${row.id}">
    ${hasSelected?"":'<option selected disabled>请选择仓库</option>'}${options}</select></details>`;
}

function replenishmentTable(rows) {
  if (!rows.length) return empty("check", "没有待处理补货单", "点击重新生成，系统会扫描低库存物品");
  return `<div class="table-wrap"><table><thead><tr><th><label class="replenishment-select-all"><input type="checkbox" id="replenishment-select-all" aria-label="全选当前补货清单"> 全选</label></th><th>物品</th><th>当前 / 安全库存</th><th>建议数量</th><th>补货数量</th><th>仓库地址</th><th>状态</th><th>操作</th></tr></thead><tbody>${rows.map((row) => `<tr><td><input type="checkbox" data-replenishment-select value="${row.id}" ${state.replenishmentSelection?.has(row.id)?"checked":""} aria-label="选取${escapeHTML(row.item_name)}"></td><td><div class="item-cell"><span class="item-glyph office">${icon(row.category_name === "礼品" ? "gift" : "office", "icon-sm")}</span><span>${escapeHTML(row.item_name)}<small class="muted" style="display:block;margin-top:3px">${escapeHTML(row.subcategory_name)}</small></span></div></td><td>${row.stock??"—"} / ${row.safety_stock} ${escapeHTML(row.unit)}${row.held?`<small class="muted">预占 ${row.held}</small>`:""}</td><td>${row.suggested_quantity} ${escapeHTML(row.unit)}${row.transfer_options?`<small class="muted">可从 ${escapeHTML(row.transfer_options)} 调拨</small>`:""}</td><td><div class="qty-control"><button data-action="qty-minus" data-id="${row.id}" aria-label="减少补货数量">${icon("minus", "icon-sm")}</button><input data-replenishment-qty="${row.id}" value="${row.quantity}" inputmode="numeric"><button data-action="qty-plus" data-id="${row.id}" aria-label="增加补货数量">${icon("plus", "icon-sm")}</button></div></td><td>${replenishmentWarehouseSelect(row)}</td><td><span class="badge badge-warning"><span class="dot"></span>待补货</span></td><td><button class="button button-secondary button-small" data-action="complete-one" data-id="${row.id}">${icon("check", "icon-sm")}完成入库</button><button class="button button-ghost button-small" data-action="cancel-replenishment" data-id="${row.id}">取消补货</button></td></tr>`).join("")}</tbody></table></div>`;
}

function monthlyClaimFilters() {
  const month = state.reportMonth || localDate().slice(0, 7);
  const [year, number] = month.split("-").map(Number);
  return { from:month + "-01",to:month + "-" + new Date(Date.UTC(year,number,0)).getUTCDate(),
    category:state.reportCategory || "",item:state.reportItem || "" };
}

async function loadMonthlyReport() {
  const request = state.monthlyRequest = {};
  const report = await api("/api/claims?" + new URLSearchParams({...monthlyClaimFilters(),
    ...(state.data.user.source==="preview"?{all:"1"}:{summary:"1"})}));
  if (state.monthlyRequest !== request) return;
  state.monthlyRows = report.rows;
  state.monthlyStats=report.summary ? report : null;
  if (state.view === "departments") updateMonthlyReportView();
}

function updateMonthlyReportView() {
  const staging=document.createElement("template");
  staging.innerHTML=renderDepartments();
  document.querySelector("#report-results")?.replaceWith(staging.content.querySelector("#report-results"));
  document.querySelector('[data-action="export-monthly"]').disabled=!state.monthlyRows?.length;
}

function reportItems() {
  return state.data.inventory.filter(item=>!state.reportCategory || item.category_code===state.reportCategory);
}

function reportItemPicker() {
  const options=[{value:"",label:"全部物品"},...itemPickerOptions(reportItems())];
  return searchPicker("report-item","物品",options,state.reportItem||"","","输入名称、SKU 或分类");
}

function renderDepartments() {
  const rows = state.monthlyRows || [];
  const departments = new Map();
  const items = new Map();
  const units = new Map();
  const orders=new Set();
  for (const row of rows) {
    const name = row.department_name || "未分配部门";
    const key = row.department_id ? "id:" + row.department_id : "name:" + name;
    const group = departments.get(key) || {name,id:row.department_id || "",count:0,quantity:0};
    const order=row.claim_group || row.id;
    orders.add(order);
    group.orders ||=(new Set());
    group.orders.add(order);
    group.count=group.orders.size;
    group.quantity += Number(row.quantity);
    departments.set(key,group);
    const keyForItem = row.item_id ?? row.item_name;
    const item = items.get(keyForItem) || {id:row.item_id,name:row.item_name,unit:row.unit,count:0,quantity:0};
    item.count++;
    item.quantity += Number(row.quantity);
    items.set(keyForItem,item);
    units.set(row.unit,(units.get(row.unit) || 0) + Number(row.quantity));
  }
  const stats=state.monthlyRows ? state.monthlyStats : null;
  const orderCount=stats?.summary.orders??orders.size;
  const lineCount=stats?.summary.lines??rows.length;
  const totals=stats?.units.map(row=>[row.unit,row.quantity])??[...units];
  const options = reportItems();
  const categories=[{value:"",label:"全部分类"},...state.data.categories.map(row=>({value:row.code,label:row.name}))];
  const selected = options.find((item) => String(item.id) === state.reportItem);
  const departmentRows = (stats?.departments??[...departments.values()]).sort((a,b) => b.count-a.count).map(({name,count,id,quantity}) => `<tr><td>${escapeHTML(name)}</td><td>${count}</td><td>${orderCount?(count*100/orderCount).toFixed(1):"0.0"}%</td>${selected ? `<td>${quantity} ${escapeHTML(selected.unit)}</td>` : ""}<td><button class="button button-ghost" data-action="department-claims" data-department="${escapeHTML(name)}" data-department-id="${escapeHTML(id)}">看明细</button></td></tr>`);
  const itemRows = (stats?.items??[...items.values()]).sort((a,b) => b.count-a.count).map((item) => `<tr><td>${item.id ? `<button class="button button-ghost" data-action="report-item" data-id="${item.id}">${escapeHTML(item.name)}</button>` : escapeHTML(item.name)}</td><td>${item.count}</td><td>${item.quantity} ${escapeHTML(item.unit)}</td></tr>`);
  const ranking = (title, columns, body) => `<section class="panel overview-panel"><div class="panel-header"><h2>${title}</h2></div>${body.length ? `<div class="table-wrap"><table><thead><tr>${columns.map((label) => `<th>${label}</th>`).join("")}</tr></thead><tbody>${(state.fullRanking ? body : body.slice(0,10)).join("")}</tbody></table></div>` : empty("chart", state.monthlyRows ? "当前筛选暂无领用" : "加载中", "")}</section>`;
  return `<div class="overview"><header class="overview-header"><h1>领用统计</h1></header><div class="filters report-filters">
    <label>月份<input class="select" id="report-month" type="month" value="${escapeHTML(state.reportMonth || localDate().slice(0,7))}"></label>
    ${searchPicker("report-category","分类",categories,state.reportCategory||"","","输入分类名称")}
    ${reportItemPicker()}
    <button class="button button-primary" data-action="export-monthly" ${rows.length ? "" : "disabled"}>导出当前明细</button>
    </div>
    <div id="report-results">
    ${state.monthlyRows ? `<p>共 ${orderCount} 张领用单 · ${lineCount} 条物品明细${totals.length ? " · " + totals.map(([unit,quantity]) => quantity + " " + escapeHTML(unit)).join("、") : ""}</p>` : ""}
    <div class="dashboard-grid report-rankings">
    ${ranking("部门领用排行", ["部门","领用单数","单数占比",...(selected ? ["领用量"] : []),"操作"],departmentRows)}
    ${ranking("当月已领用物品", ["物品","领用次数","领用数量"],itemRows)}</div>
    ${Math.max(departmentRows.length,itemRows.length)>10 ? `<div><button class="button button-secondary" data-action="toggle-ranking">${state.fullRanking ? "收起" : "展开完整排行"}</button></div>` : ""}
    <section class="panel overview-panel"><div class="panel-header"><h2>领用单据</h2><button class="button button-secondary" data-action="department-claims" ${rows.length ? "" : "disabled"}>查看全部</button></div>${state.monthlyRows ? claimsTable(rows.slice(0,10),true) : ""}</section></div></div>`;
}

function importDefaultsFromBrowser() {
  try { return JSON.parse(localStorage.getItem("lingwutai-import-defaults:"+state.data.user.id))||{}; }
  catch { return {}; }
}

function rememberImportDefaults(defaults) {
  try { localStorage.setItem("lingwutai-import-defaults:"+state.data.user.id,JSON.stringify(defaults)); }
  catch { /* The batch still works when storage is unavailable. */ }
}

function inventoryImportModal(mode="new",draft=null) {
  const tabs=[["new","更新库存"],["count","分仓盘点"],["full","完整模板"]];
  const warehouses=inventoryWarehouseChoices();
  const saved=draft?.settings||importDefaultsFromBrowser();
  const warehouseId=draft?.warehouseId??draft?.settings?.warehouseId??selectedInventoryWarehouse()?.id??saved.warehouseId;
  const selectedWarehouse=warehouses.find(row=>row.id===warehouseId)||warehouses[0];
  const categories=importCategories(selectedWarehouse?.id);
  const activeCategory=categories.find(row=>row.code===state.inventoryCategory);
  const categoryId=draft?.settings?.categoryId||activeCategory?.id||saved.categoryId;
  const subcategoryId=draft?.settings?.subcategoryId||(activeCategory?state.inventorySubcategory:null)||saved.subcategoryId;
  const warehouseOptions=warehouses.map(row=>`<option value="${row.id}" ${row.id===selectedWarehouse?.id?"selected":""}>${escapeHTML([row.name,row.address].filter(Boolean).join(" · "))}</option>`).join("");
  const defaults=mode==="new"?`<label class="field">本批记账仓库<select class="input" id="import-default-warehouse">${warehouseOptions}</select></label>
    <details class="import-advanced" ${draft?.autoDetect===false?"open":""}><summary>分类、单位和安全库存设置</summary>
    <label class="import-auto-toggle"><input type="checkbox" id="import-auto-detect" ${draft?.autoDetect===false?"":"checked"}> 自动识别分类和计量单位</label>
    <p class="muted" id="import-auto-help" hidden>沿用已有档案。新物品的分类和单位可在导入前核对。</p>
    <div class="field-grid">
      <label class="field" data-manual-import>默认大类<select class="input" id="import-default-category">${categories.map(row=>`<option value="${row.id}" ${row.id===categoryId?"selected":""}>${escapeHTML(row.name)}</option>`).join("")}</select></label>
      <label class="field" data-manual-import>默认小类<select class="input" id="import-default-subcategory"></select></label>
      <label class="field" data-manual-import>新物品默认单位<input class="input" id="import-default-unit" maxlength="12" value="${escapeHTML(saved.unit||"个")}" placeholder="如 个、包、盒"></label>
      <label class="field">本批安全库存<input class="input" id="import-default-safety" type="number" min="0" step="1" value="${escapeHTML(saved.safety??0)}"></label>
    </div>
    </details>
    <label class="field">物品名称和库存数量<textarea class="input import-paste" rows="4" id="inventory-paste" placeholder="从 Excel 粘贴两列，或输入：签字笔 0.5mm，20">${escapeHTML(draft?.text||"")}</textarea></label>
    <button class="button button-primary" data-action="preview-paste-inventory">预览粘贴内容</button>`:mode==="count"?`<p>只填写本次实盘数量。留空跳过，填 0 表示实盘为零。</p>
    <label class="field">盘点仓库<select class="input" id="import-count-warehouse">${warehouseOptions}</select></label>
    <button class="button button-primary" data-action="start-online-count">开始在线盘点</button>`:
    `<p>可混合导入多个仓库。表内填写的仓库优先，空白行按下方选择记账。</p>
    <label class="field">未填写仓库时记入<select class="input" id="import-default-warehouse">${warehouseOptions}</select></label>`;
  const action=mode==="new"?"download-quick-template":mode==="count"?"download-count-template":"download-template";
  const description=mode==="count"?"按实盘数量记录盘点差异；填 0 表示盘点为零，留空跳过。":mode==="full"?"使用完整模板核对物品分类、单位和仓库后更新库存。":"按表格中的更新后数量覆盖对应仓库库存；填 0 记为零，留空跳过。";
  openModal(`<div class="modal-header"><div><h2>${tabs.find(([key])=>key===mode)?.[1]||"更新库存"}</h2>
    <p>${description}</p></div></div>
    <div class="import-toolbar"><button class="button button-secondary" data-action="manual-intake" data-warehouse="${selectedWarehouse?.id||""}">采购到货入库</button>
      <details class="maintenance-menu"><summary>其它操作</summary><div class="import-more-menu">
        ${tabs.filter(([key])=>key!==mode).map(([key,label])=>`<button class="button button-ghost" data-action="inventory-import-mode" data-mode="${key}">${key==="full"?"完整模板导入":label}</button>`).join("")}
        <button class="button button-ghost" data-action="stock-import-history">库存导入记录</button>
      </div></details></div>
    ${defaults}
    <div class="import-zone" id="import-zone"><h3>${mode==="count"?"上传分仓盘点模板（Excel）":"上传 Excel 或 CSV"}</h3>
      <p>${mode==="new"?"自备表至少含名称和数量，可逐行填写单位、位置。":mode==="count"?"只填实盘数量，保留原表和隐藏列。":"请使用新版模板，库存数量填该仓的更新后数量。"}</p>
      <input id="inventory-file" type="file" accept="${mode==="count"?".xlsx":".xlsx,.csv"}" hidden><button class="button button-primary" data-action="choose-import">选择文件</button></div>
    <div class="modal-footer"><button class="button button-secondary" data-action="${action}">${mode==="count"?"下载盘点模板":mode==="new"?"下载简化模板":"下载模板"}</button>
      <button class="button button-secondary" data-action="close-modal">关闭</button></div>`);
  modalRoot.firstElementChild.dataset.importMode=mode;
  if (mode==="new") {
    updateQuickImportSubcategories(subcategoryId);
    syncImportDetection();
  }
}

function syncImportDetection() {
  const enabled=modalRoot.querySelector("#import-auto-detect").checked;
  modalRoot.querySelector("#import-auto-help").hidden=!enabled;
  for (const field of modalRoot.querySelectorAll("[data-manual-import]")) field.hidden=enabled;
}

function importCategories(warehouseId) {
  if (!warehouseId) return [];
  const scope=catalogScopeId(warehouseId);
  const children=new Set(state.data.subcategories.filter(row=>row.warehouse_id===scope).map(row=>row.category_id));
  return state.data.categories.filter(row=>row.warehouse_id===scope&&children.has(row.id));
}

function updateQuickImportSubcategories(selectedId) {
  const categoryId=Number(modalRoot.querySelector("#import-default-category").value);
  const options=state.data.subcategories.filter(row=>row.category_id===categoryId).map(row=>new Option(row.name,row.id,false,row.id===selectedId));
  modalRoot.querySelector("#import-default-subcategory").replaceChildren(...options);
}

function desktopEmployee() {
  return !/Android|iPhone|iPad|HarmonyOS|Mobile/i.test(navigator.userAgent) &&
    !(navigator.platform==="MacIntel" && navigator.maxTouchPoints>1);
}

function requiresOnsiteScan() {
  const region=state.regional;
  return Boolean(region && (region.scanOnly || region.visitor || (region.home && region.region!==region.home)));
}

function employeeCategoryGroups() {
  const activeCodes=new Set(state.data.inventory.filter(item=>item.active!==0 && item.can_claim!==0).map(item=>item.category_code));
  const groups=new Map();
  for (const row of state.data.categories) {
    if (!row.employee_visible || !activeCodes.has(row.code)) continue;
    const key=row.name.normalize("NFKC").trim();
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  return groups;
}

function renderEmployee() {
  const user = state.data.user;
  const desktop=desktopEmployee();
  const canProxy=Boolean(state.regional && user.permissions?.includes("toolkit_proxy"));
  const proxyPage=canProxy && state.toolkitProxyPage;
  app.className = "employee-shell";
  app.innerHTML = `<header class="employee-header"><div class="employee-top"><div class="employee-brand"><div class="brand-mark">${icon("logo", "icon-sm")}</div><span>领物台</span></div><div class="employee-profile"><div class="employee-profile-copy"><strong>${escapeHTML(user.name)}</strong><span>${escapeHTML(user.department)}</span></div><div class="avatar">${avatarContent(user)}</div></div></div><div class="employee-greeting"><h1>需要领取什么？</h1><p>系统会自动记录你的身份和部门。</p>${canSwitchPortal() ? `<button class="button button-secondary button-small portal-switch" data-action="switch-role">${icon("home","icon-sm")}进入管理后台</button>` : ""}</div></header>
  <main class="employee-main">${regionalControls()}${proxyPage?`<button class="button button-secondary button-small" data-action="employee-home">返回员工首页</button>${renderToolkitProxy()}`:
    `${canProxy?'<div class="onboarding-banner"><div class="onboarding-banner-copy"><strong>入职工具包代领</strong><span>选新人、批量提交、查看审批进度。</span></div><button class="button button-blue button-small" data-action="employee-toolkit-proxy">打开代领</button></div>':""}<div class="section-heading"><h2>领用分类</h2></div><div class="employee-categories">${[...employeeCategoryGroups()].map(([name,rows])=>`<button class="employee-category ${name==="礼品"?"gift":"office"}" data-action="claim-category" data-category="${escapeHTML(rows[0].code)}" data-label="${escapeHTML(name)}"><span class="category-icon">${icon(name==="礼品"?"gift":"office","icon-lg")}</span><strong>${escapeHTML(name)}</strong>${icon("chevron","icon-sm icon-chevron")}</button>`).join("")}</div>`}</main>
  <nav class="bottom-nav" aria-label="员工端导航"><button class="active" data-action="employee-home" aria-current="page">${icon("home")}首页</button>${desktop?"":`<button data-action="scan">${icon("scan")}扫码</button>`}<button data-action="employee-history">${icon("clipboard")}我的领用</button></nav>`;

  if (!proxyPage && (state.data.kitPending || state.data.onboardingNeeded)) {
    const pending=state.data.kitPending;
    document.querySelector(".employee-main")?.insertAdjacentHTML("afterbegin", `<div class="onboarding-banner"><div class="alert-icon">${icon("briefcase","icon-sm")}</div><div class="onboarding-banner-copy"><strong>${pending?"入职工具包待确认":"入职工具包"}</strong><span>${pending?"管理员确认后即可领取。":desktop?"提交申请后由管理员确认。":"扫描入职工具包二维码提交申请。"}</span></div><button class="button button-blue button-small" data-action="${pending?"desktop-history":"scan-welcome-kit"}">${pending?"查看申请":desktop?"提交申领":"扫码申领"}</button></div>`);
  }
}

function groupEmployeeClaims(rows) {
  const groups=new Map();
  for (const row of rows) {
    const key=row.claim_group||"single:"+row.id;
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  return [...groups.values()];
}

function isWelcomeKitOrder(rows) {
  return rows.some(row=>row.pickup_qr_code==="welcome-kit" || row.claim_group?.startsWith("welcome:"));
}

function employeeClaimGroups(groups) {
  return groups.map(rows=>{
    const first=rows.reduce((oldest,row)=>row.id<oldest.id?row:oldest);
    const kit=isWelcomeKitOrder(rows);
    const title=kit ? "入职工具包" : rows.length===1 ? first.item_name : rows.length+" 种物品";
    const location=first.warehouse_name;
    return `<details class="employee-claim-order">
      <summary><span class="employee-order-icon">${icon("clipboard","icon-sm")}</span><span><strong>${escapeHTML(title)}</strong><small>#${first.id} · ${formatTime(first.created_at)}${location?" · "+escapeHTML(location):""}${first.supplement_key?" · 管理员补录":""}</small></span>${icon("chevron","icon-sm employee-order-chevron")}</summary>
      <div class="employee-order-body"><ul>${rows.map(row=>`<li><span>${escapeHTML(row.item_name)}${row.note?`<small>${escapeHTML(row.note)}</small>`:""}</span><strong>${row.quantity} ${escapeHTML(row.unit)}</strong></li>`).join("")}</ul>
      ${kit || (state.regional && (state.regional.visitor || (state.personalClaimRegion||state.regional.region)!==state.regional.home))?"":`<button type="button" class="button button-secondary" data-action="claim-again" data-id="${first.id}">整单再次领用</button>`}</div>
    </details>`;
  }).join("");
}

async function employeeHistoryModal(query="",page=1) {
  const user=state.data.user;
  const request=state.employeeHistoryRequest={};
  const keyword=normalizeSearch(query).trim();
  const params=new URLSearchParams({scope:"mine",page});
  if (/^#?[1-9]\d*$/.test(keyword)) params.set("claim",keyword.replace(/^#/,""));
  else if (keyword) params.set("q",keyword);
  state.employeeRequestStatus="completed";
  const [{rows,total,size},picker]=await Promise.all([
    api(personalClaimPath("/api/claims",params)),personalClaimRegionPicker(),
  ]);
  if (state.employeeHistoryRequest!==request) return;
  state.employeeHistoryQuery=query;
  const groups=groupEmployeeClaims(rows);
  const pages=Math.max(1,Math.ceil(total/size));
  openModal(`<div class="modal-header"><div><h2>我的领用</h2><p>${escapeHTML(user.department)} · 共 ${total} 次领用</p></div><button class="modal-close" aria-label="关闭" data-action="close-modal">${icon("x","icon-sm")}</button></div>
    ${picker}${employeeClaimTabs("completed")}
    <form id="employee-claim-search" class="employee-order-search"><input class="input" name="q" type="search" aria-label="搜索我的领用记录" placeholder="单号、物品、SKU 或仓库" value="${escapeHTML(query)}"><button class="button button-secondary">查找</button></form>
    <div class="employee-order-list">${groups.length ? employeeClaimGroups(groups) : empty("clipboard",keyword?"没有匹配的领用记录":"还没有领用记录",keyword?"可尝试缩短关键词或核对单号":"完成首次领用后会显示在这里")}</div>
    ${pages>1?`<div class="report-pages"><button class="button button-secondary" data-action="employee-history-page" data-page="${page-1}" ${page<=1?"disabled":""}>上一页</button><span>${page} / ${pages}</span><button class="button button-secondary" data-action="employee-history-page" data-page="${page+1}" ${page>=pages?"disabled":""}>下一页</button></div>`:""}
    <div class="modal-footer"><button class="button button-primary" data-action="close-modal">关闭</button></div>`);
}

function empty(glyph, title, copy) {
  return `<div class="empty">${icon(glyph)}<strong>${title}</strong><span>${copy}</span></div>`;
}

function formatTime(value) {
  if (!value) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(String(value).replace(" ", "T") + (/Z$|[+-]\d{2}:\d{2}$/.test(String(value)) ? "" : "Z"));
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 16);
  return new Intl.DateTimeFormat("zh-CN", { month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hour12:false, timeZone:"Asia/Shanghai" }).format(date);
}

// Keep the claim form inside the WebView, including when the soft keyboard opens.
function fitClaimViewport() {
  const backdrop = modalRoot.querySelector(".claim-backdrop");
  if (!backdrop) return;
  const viewport = window.visualViewport;
  const useVisual = viewport && viewport.scale === 1 && viewport.height > 0;
  backdrop.style.height = (useVisual ? viewport.height : window.innerHeight) + "px";
  backdrop.style.top = (useVisual ? viewport.offsetTop : 0) + "px";
}

function watchClaimViewport(active) {
  const method = active ? "addEventListener" : "removeEventListener";
  window[method]("resize", fitClaimViewport);
  window.visualViewport?.[method]("resize", fitClaimViewport);
  window.visualViewport?.[method]("scroll", fitClaimViewport);
  if (active) fitClaimViewport();
}

function openModal(content, wide = false, className = "") {
  if (!modalRoot.firstElementChild) modalRoot.returnFocus=document.activeElement;
  modalRoot.innerHTML = `<div class="modal-backdrop" data-action="close-modal"><section class="modal ${wide ? "wide" : ""} ${className}" data-modal role="dialog" aria-modal="true" tabindex="-1">${content}</section></div>`;
  const modal=modalRoot.querySelector("[data-modal]");
  const isClaim=modal.classList.contains("employee-claim-dialog");
  modal.parentElement.classList.toggle("claim-backdrop",isClaim);
  watchClaimViewport(isClaim);
  if (modal.querySelector("#claim-qr-items")) updateQrGroupSelection();
  const heading=modal.querySelector("h2");
  if (heading) {
    heading.id="active-dialog-title";
    modal.setAttribute("aria-labelledby",heading.id);
  }
  modal.focus({preventScroll:true});
}

function closeModal() {
  watchClaimViewport(false);
  state.employeeHistoryRequest=null;
  modalRoot.innerHTML="";
  const trigger=modalRoot.returnFocus;
  modalRoot.returnFocus=null;
  if (trigger?.isConnected && !trigger.disabled) trigger.focus({preventScroll:true});
}

function openToolkitEditor(row=state.regionalToolkit.qr,missing=[]) {
  const draft=row||{name:"入职工具包",target:"custom-items",warehouse_id:1};
  return workflowModal("编辑工具包配置",`
    ${missing.length?`<p role="status">请手动补选未匹配的物品 · ${escapeHTML(missing.join("、"))}</p>`:""}
    ${qrEditor(draft,true)}
    <label class="onboarding-select-person"><input type="checkbox" id="toolkit-enabled" ${state.regionalToolkit.configured?"checked":""}> 启用申领和推送</label>`,
    "toolkit-save","welcome-kit");
}

function qrEditor(row,toolkit=false) {
  const open=new Set(state.data.categories.filter((category)=>category.employee_visible).map((category)=>category.id));
  const eligible=state.data.inventory.filter((item)=>Number(item.active??1)===1 && open.has(item.category_id));
  const selected=new Set(row?.itemIds || []);
  const category=state.data.categories.find(entry=>entry.code===row?.target);
  if (category) for (const item of eligible) if (item.category_id===category.id) selected.add(item.id);
  if (row?.target==="welcome-kit") {
    for (const sku of ["OFF-001","KIT-TISSUE","OFF-002"]) {
      const matches=eligible.filter((item)=>item.sku===sku);
      if (matches.length===1) selected.add(matches[0].id);
    }
  }
  const eligibleIds=new Set(eligible.map((item)=>item.id));
  const candidates=state.data.inventory.filter((item)=>selected.has(item.id) || eligibleIds.has(item.id));
  const groups=new Map();
  const categories=new Map(state.data.categories.map(category=>[category.id,category]));
  const warehouseNames=new Map(state.data.warehouses.map(warehouse=>[warehouse.id,warehouse.name]));
  for (const item of candidates) {
    if (!groups.has(item.category_id)) groups.set(item.category_id,{name:item.category_name||"未分类",children:new Map()});
    const {children}=groups.get(item.category_id);
    if (!children.has(item.subcategory_id)) children.set(item.subcategory_id,{name:item.subcategory_name||"未细分",items:[]});
    children.get(item.subcategory_id).items.push(item);
  }
  const groupHeader=(name,items,open)=>{
    const options=items.filter(item=>eligibleIds.has(item.id));
    const checked=options.filter(item=>selected.has(item.id)).length;
    return `<details class="qr-category-group" data-qr-group ${open?"open":""}><summary>
      ${icon("chevron","icon-sm")}<span>${escapeHTML(name)}</span>
      <label class="qr-group-select"><input type="checkbox" data-qr-group-select aria-label="全选${escapeHTML(name)}"
        ${options.length&&checked===options.length?"checked":""} ${options.length?"":"disabled"}><span>全选</span></label>
      <small data-qr-group-count>${items.filter(item=>selected.has(item.id)).length} / ${items.length}</small></summary>`;
  };
  const renderItem=item=>`<div class="qr-picker-row qr-quantity-row" data-qr-item-label="${itemSearchText(item)}">
    <label><input type="checkbox" data-qr-item value="${item.id}" ${selected.has(item.id)?"checked":""}
      ${eligibleIds.has(item.id)?"data-qr-eligible":selected.has(item.id)?"":"disabled"}><span>${escapeHTML(item.name)}<small>${eligibleIds.has(item.id)?escapeHTML(item.sku||""):"已暂停领用，请取消勾选"}</small></span></label>
    <input class="input qr-item-qty" id="qr-item-qty-${item.id}" type="number" inputmode="numeric" aria-label="${escapeHTML(item.name)}可领数量" min="1" max="100" step="1" value="${row?.itemQuantities?.[item.id] ?? 1}" ${selected.has(item.id)?"":"disabled"}>
  </div>`;
  const categoryNames=[...groups.values()].map(group=>group.name);
  const grouped=[...groups].map(([id,group])=>{
    const items=[...group.children.values()].flatMap(child=>child.items);
    const warehouse=warehouseNames.get(categories.get(id)?.warehouse_id);
    const name=warehouse&&categoryNames.filter(value=>value===group.name).length>1?group.name+" · "+warehouse:group.name;
    return groupHeader(name,items,items.some(item=>selected.has(item.id)))+`
      <div class="qr-category-children">${[...group.children.values()].map(child=>
        groupHeader(child.name,child.items,child.items.some(item=>selected.has(item.id)))+child.items.map(renderItem).join("")+"</details>"
      ).join("")}</div></details>`;
  }).join("");
  return `<div class="form-stack qr-editor">
    <div class="qr-editor-basics"><label class="field">扫码页名称<input class="input" id="claim-qr-name" maxlength="80" value="${escapeHTML(row?.name || "")}" placeholder="例如 入职工具包"></label>
    <label class="field">${toolkit?"领取位置":"出库仓库"}<select class="input" id="claim-qr-warehouse">${warehouseOptions(row?.warehouse_id??category?.warehouse_id??1,"")}</select></label></div>
    ${row && row.target!=="custom-items" ? '<p class="muted qr-editor-note">整类领用会自动包含后续新增物品。更改勾选或数量后将改为固定清单。</p>' : ""}
    <p class="muted qr-editor-note">${toolkit?"整份工具包最多 50 种。":"员工每次最多申领 50 种，可配置更多物品。"}搜索后全选仅作用于匹配项。</p>
    <fieldset id="claim-qr-items" class="qr-picker"><legend>可领取物品 <span class="muted" id="claim-qr-count">已选 ${selected.size} 项</span></legend>
      <input class="input" id="claim-qr-item-search" type="search" placeholder="搜索物品名称或 SKU" aria-label="搜索可领取物品">
      <div class="qr-picker-heading"><span>物品</span><span>${toolkit?"每份数量":"每项可领数量"}</span></div>
      <div class="qr-picker-list qr-grouped-picker">${grouped}<p class="muted" id="claim-qr-empty" ${candidates.length?"hidden":""}>${candidates.length?"没有匹配的物品":"没有开放领用的物品"}</p></div>
    </fieldset>
  </div>`;
}

function updateQrGroupSelection() {
  const count=modalRoot.querySelector("#claim-qr-count");
  if (!count) return;
  count.textContent="已选 "+modalRoot.querySelectorAll("[data-qr-item]:checked").length+" 项";
  for (const group of modalRoot.querySelectorAll("[data-qr-group]")) {
    const items=[...group.querySelectorAll("[data-qr-item-label]:not([hidden]) [data-qr-item]")];
    const eligible=items.filter(item=>item.hasAttribute("data-qr-eligible"));
    const checked=eligible.filter(item=>item.checked).length;
    const toggle=group.querySelector(":scope > summary [data-qr-group-select]");
    toggle.disabled=!eligible.length;
    toggle.checked=eligible.length>0&&checked===eligible.length;
    toggle.indeterminate=checked>0&&checked<eligible.length;
    group.querySelector(":scope > summary [data-qr-group-count]").textContent=items.filter(item=>item.checked).length+" / "+items.length;
  }
}

function setQrItemChecked(input,checked) {
  input.checked=checked;
  modalRoot.querySelector("#qr-item-qty-"+input.value).disabled=!checked;
}

function customQrModal(qr,warehouse,category=null,repeat=null) {
  const ids=new Set(qr.itemIds);
  const newHireKit=Boolean(warehouse.kitEligibility && state.regional) || warehouse.kitEligibility==="new-hire";
  const codes=Array.isArray(category)?category:[category];
  const items=state.data.inventory.filter((item)=>ids.has(item.id) && (!category||codes.includes(item.category_code)) && Number(item.active??1)===1 &&
    (!warehouse.stock||warehouse.stock.has(item.id)) && state.data.categories.some((row)=>row.id===item.category_id&&row.employee_visible));
  employeeClaimPicker(qr.name,warehouse,items,{
    custom:true,repeat,
    requiredKitCount:newHireKit?(warehouse.requiredKitCount??ids.size):null,
    kitQuantities:newHireKit && state.regional ? qr.itemQuantities : null,
    itemLimit:item=>qr.itemQuantities?.[item.id]??100
  });
}

function welcomeKitModal(warehouse = {}, repeat=null) {
  state.claimWarehouse = warehouse;
  state.kitAttempt = null;
  const suggested=repeat?.[0]?.quantity??1;
  const kitAvailable=!warehouse.stock || (warehouse.stock.size===3 && [...warehouse.stock.values()].every(quantity=>quantity>=suggested));
  openModal(`<div class="modal-header"><h2>${escapeHTML(warehouse.title || "入职工具包")}</h2></div><p>每份含一支笔、一包纸巾、一本笔记本。</p>
    ${claimWarehouseLabel(warehouse)}
    ${!kitAvailable ? '<p role="status">当前仓库的工具包物品未配齐，请联系行政。</p>' : ""}
    <p>每个账号限领 1 份，管理员确认后出库。</p>
    <div class="modal-footer"><button class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" data-action="submit-kit" ${state.data.user.source === "preview" || !kitAvailable ? "disabled" : ""}>提交申领</button></div>`);
}

function employeeItemSearch() {
  return `<label class="employee-item-search">${icon("search","icon-sm")}<input class="input" type="search" id="employee-item-search" aria-label="搜索物品" placeholder="搜索物品名称或 SKU"></label><p id="employee-item-search-empty" class="muted" role="status" hidden>没有匹配的物品</p>`;
}

function itemSearchText(item) {
  return escapeHTML(itemSearchFields(item));
}

function claimWarehouseLabel(warehouse) {
  const row=state.data.warehouses?.find((entry)=>entry.id===(warehouse.id??1));
  if (warehouse.locations?.length>1) {
    const options=warehouse.locations.map(location=>
      `<option value="${escapeHTML(location.code)}" ${location.code===warehouse.category?"selected":""}>${escapeHTML(location.name)}</option>`).join("");
    return `<label class="claim-warehouse claim-location-choice">${icon("boxes","icon-sm")}<span>领取位置</span>
      <select aria-label="领取位置" id="mobile-claim-location">${options}</select>
      ${row?.address?`<small>${escapeHTML(row.address)}</small>`:""}</label>`;
  }
  return row ? `<p class="claim-warehouse">${icon("boxes","icon-sm")}<span>领取位置 · ${escapeHTML(row.name)}${row.address?`<small>${escapeHTML(row.address)}</small>`:""}</span></p>` : "";
}

function claimModal(categoryCode,warehouse={},repeat=null) {
  const category=state.data.categories.find(row=>row.code===categoryCode && row.employee_visible);
  if (!category) return toast("该分类暂未开放领用");
  const items=state.data.inventory.filter(item=>item.category_code===categoryCode && Number(item.active??1)===1 &&
    (!warehouse.stock||warehouse.stock.has(item.id)));
  employeeClaimPicker(warehouse.title||category.name,warehouse,items,{repeat});
}

function desktopWarehouseModal(category,repeat=null) {
  state.desktopRepeat=repeat;
  const title=state.data.categories.find(row=>row.code===category)?.name||"申领物品";
  return workflowModal(title,`<label class="field">出库仓库<select class="input" id="desktop-warehouse">${warehouseOptions(1)}</select></label>
    <p class="muted">选择需要领取的仓库，提交后等管理员确认。</p>`,"desktop-start-selection",category,false,"选择物品");
}

async function openDesktopSelection(category,warehouseId=1,repeat=null,locations=null,trigger=null) {
  const query=new URLSearchParams({category,warehouse:warehouseId});
  const plan=await api("/api/desktop-claims?"+query);
  if (trigger && !trigger.isConnected) return;
  const stock=new Map(plan.stock.map(row=>[row.item_id,row.quantity]));
  const items=state.data.inventory.filter(item=>stock.has(item.id));
  const title=category==="welcome-kit" ? "入职工具包" : state.data.categories.find(row=>row.code===category)?.name||"申领物品";
  const kitQuantities=plan.kitLines && Object.fromEntries(plan.kitLines.map(line=>[line.itemId,line.quantity]));
  return employeeClaimPicker(title,{id:plan.warehouseId,stock,category,locations},items,{desktop:true,requiredKitCount:plan.kitCount,kitQuantities,repeat});
}

function mobileCategorySelection(rows) {
  const locations=rows.flatMap(row=>{
    const warehouse=state.data.warehouses?.find(entry=>entry.id===(row.warehouse_id??1));
    return warehouse ? [{id:warehouse.id,name:warehouse.name,code:row.code}] : [];
  });
  const first=locations.find(location=>location.id===1) || locations[0];
  if (!first) return toast("该分类暂无可用的领取位置，请联系行政");
  return openDesktopSelection(first.code,first.id,null,locations);
}

function employeeClaimPicker(title,warehouse,items,{custom=false,desktop=false,repeat=null,requiredKitCount=null,kitQuantities=null,itemLimit=()=>Infinity}={}) {
  state.claimWarehouse=warehouse;
  state.employeeClaimAttempt=null;
  const user=state.data.user;
  const hasDepartment=Boolean(user.departmentId && user.department!=="未分配部门");
  const rows=items.map(item=>({item,limit:Math.max(0,Math.min(itemLimit(item),warehouse.stock?warehouse.stock.get(item.id)??0:item.stock))}))
    .sort((a,b)=>Number(b.limit>0)-Number(a.limit>0));
  const quantities=new Map();
  for (const row of repeat||[]) quantities.set(row.item_id,(quantities.get(row.item_id)||0)+row.quantity);
  if (repeat?.some(row=>!rows.some(entry=>entry.item.id===row.item_id && entry.limit>=quantities.get(row.item_id)))) {
    return openModal(`<div class="modal-header"><h2>当前仓库无法整单领取</h2></div><p>原单有物品不可领或数量不足，请选择有足够库存的仓库。</p><div class="modal-footer"><button class="button button-primary" data-action="close-modal">关闭</button></div>`);
  }
  const isKit=requiredKitCount!==null;
  const kitQuantity=item=>kitQuantities?.[item.id]??1;
  const kitAvailable=!isKit || (requiredKitCount>0 && rows.length===requiredKitCount && rows.every(row=>row.limit>=kitQuantity(row.item)));
  const canSubmit=user.source!=="preview" && hasDepartment && kitAvailable;
  openModal(`<div class="modal-header employee-claim-header"><div><h2>${escapeHTML(title)}</h2><p>${escapeHTML(user.name)} · ${escapeHTML(user.department)}</p></div><button class="modal-close" aria-label="关闭" data-action="close-modal">${icon("x","icon-sm")}</button></div>
    <div class="employee-claim-picker">
      ${claimWarehouseLabel(warehouse)}
      <p class="muted claim-approval-note">管理员确认后出库</p>
      ${hasDepartment ? "" : '<p role="alert">钉钉部门尚未同步，请重新登录或联系管理员。</p>'}
      ${isKit ? `<p role="status">${kitAvailable?(desktop?"本次申请为一整份工具包。":"每位新人限领 1 份，包含下列物品。"):"当前仓库的工具包物品未配齐，请联系行政。"}</p>` : rows.length ? employeeItemSearch() : ""}
      ${!isKit && rows.some(row=>row.limit>0) ? '<div class="employee-claim-columns"><strong>可领取物品</strong><span>点数字可直接输入</span></div>' : ""}
      <div class="employee-claim-list" role="list" aria-label="可领取物品">${rows.map(({item,limit})=>{
        const quantity=isKit ? (limit>=kitQuantity(item)?kitQuantity(item):0) : quantities.get(item.id)??0;
        const name=escapeHTML(item.name);
        return `<div class="employee-claim-row${quantity?" is-selected":""}" role="listitem" data-claim-search-text="${itemSearchText(item)}" data-claim-item="${item.id}" data-limit="${limit}">
          <span class="employee-claim-icon" aria-hidden="true">${icon(item.category_code==="gift"?"gift":"boxes","icon-sm")}</span>
          <div class="employee-claim-description"><strong>${name}</strong><small>${escapeHTML(item.subcategory_name||item.category_name||"")}<span class="employee-claim-sku">${item.sku?" · "+escapeHTML(item.sku):""}</span></small>
          ${!isKit && limit ? `<span class="claim-stock-available">可领 ${limit} ${escapeHTML(item.unit)}</span>` : ""}</div>
          ${isKit && quantity ? `<span class="claim-kit-quantity"><output>${quantity}</output> ${escapeHTML(item.unit)}</span>` : isKit ? '<span class="claim-stock-empty">库存不足</span>' :
          limit ? `<div class="claim-quantity-field"><div class="claim-stepper" role="group" aria-label="${name}数量调整">
            <button class="claim-step-minus" type="button" data-claim-step="-1" aria-label="减少${name}" ${quantity?"":"disabled"}>${icon("minus","icon-sm")}</button>
            <input type="text" inputmode="numeric" autocomplete="off" spellcheck="false" value="${quantity}" data-claim-quantity aria-label="${name}领用数量" aria-describedby="claim-qty-error-${item.id}">
            <button class="claim-step-plus" type="button" data-claim-step="1" aria-label="增加${name}" ${quantity>=limit?"disabled":""}>${icon("plus","icon-sm")}</button>
          </div><small class="claim-quantity-error" id="claim-qty-error-${item.id}" hidden></small></div>` :
          '<span class="claim-stock-empty">缺货</span>'}
        </div>`;
      }).join("") || '<p class="muted">暂无可领物品</p>'}</div>
      ${custom?"":'<label class="field claim-note">用途说明<input class="input" id="claim-note" maxlength="500" placeholder="选填"></label>'}
    </div>
    <div class="modal-footer employee-claim-footer"><p id="employee-claim-summary" role="status"></p>
      <button class="button button-primary" data-action="submit-employee-items" data-mode="${desktop?"desktop":custom?"custom":"category"}" data-allowed="${canSubmit}" disabled>提交申领</button>
    </div>`,false,"employee-claim-dialog");
  updateEmployeeClaimSummary();
}

function readEmployeeClaimQuantity(input) {
  const value=input.value.trim().replace(/[０-９]/g,digit=>String(digit.charCodeAt(0)-0xFF10));
  if (!value) return 0;
  const number=Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(number) ? number : null;
}

function employeeClaimSelection() {
  const lines=[];
  let invalid=false;
  for (const row of modalRoot.querySelectorAll("[data-claim-item]")) {
    const input=row.querySelector("[data-claim-quantity]");
    const quantity=input ? readEmployeeClaimQuantity(input) : Number(row.querySelector("output")?.value||0);
    if (quantity===null || quantity>Number(row.dataset.limit)) invalid=true;
    else if (quantity>0) lines.push({itemId:Number(row.dataset.claimItem),quantity});
  }
  return {lines,invalid};
}

function updateEmployeeClaimSummary() {
  const {lines,invalid}=employeeClaimSelection();
  const summary=modalRoot.querySelector("#employee-claim-summary");
  const submit=modalRoot.querySelector('[data-action="submit-employee-items"]');
  if (!summary || !submit) return;
  const overLineLimit=lines.length>50;
  summary.textContent=invalid ? "请检查领用数量" : overLineLimit ? "每次最多选择 50 种物品" :
    lines.length ? "已选 "+lines.length+" 种 · "+lines.reduce((sum,line)=>sum+line.quantity,0)+" 件" : "尚未选择物品";
  summary.classList.toggle("has-error",invalid||overLineLimit);
  submit.disabled=submit.dataset.allowed!=="true" || !lines.length || invalid || overLineLimit || Boolean(submit.dataset.pending);
}

function updateEmployeeClaimQuantity(input,normalize=false) {
  const row=input.closest("[data-claim-item]");
  const limit=Number(row.dataset.limit);
  const quantity=readEmployeeClaimQuantity(input);
  const message=quantity===null ? "请输入整数" : quantity>limit ? "最多可领 "+limit : "";
  const error=row.querySelector(".claim-quantity-error");
  error.textContent=message;
  error.hidden=!message;
  input.setAttribute("aria-invalid",String(Boolean(message)));
  if (normalize && !message) input.value=String(quantity);
  row.classList.toggle("is-selected",!message && quantity>0);
  row.querySelector(".claim-step-minus").disabled=!message && quantity===0;
  row.querySelector(".claim-step-plus").disabled=!message && quantity===limit;
  updateEmployeeClaimSummary();
}

function stepEmployeeClaim(button) {
  if (modalRoot.querySelector("[data-pending]")) return;
  const row=button.closest("[data-claim-item]");
  const input=row.querySelector("[data-claim-quantity]");
  const limit=Number(row.dataset.limit);
  const prior=Math.min(limit,readEmployeeClaimQuantity(input)??0);
  const quantity=Math.max(0,Math.min(limit,prior+Number(button.dataset.claimStep)));
  input.value=String(quantity);
  updateEmployeeClaimQuantity(input);
  if (button.disabled) input.focus({preventScroll:true});
}

const itemClaimAccessLabels={open:"随分类开放",restricted:"仅指定人员",paused:"暂停领用"};

function itemModal(item = null) {
  const warehouseId=item?.warehouse_id??selectedCatalogWarehouseId();
  if (!warehouseId) return toast("请先选择库存位置再新增物品");
  const {categories,subcategories:warehouseSubcategories}=warehouseCatalog(warehouseId);
  const quantity=item?inventoryBalances(item,inventoryBalancesByItem()).find(row=>row.warehouse_id===warehouseId)?.quantity:0;
  if (quantity==null) return toast("未获取到分仓库存，请刷新后重试");
  if (item) item={...item,stock:quantity};
  const removable=item && canDeleteInventoryItem(item) && canWriteItemDeletion();
  const crossWarehouse=Boolean(item && selectedCatalogWarehouseId() && warehouseId!==selectedCatalogWarehouseId());
  const itemWarehouse=state.data.warehouses.find(w=>w.id===warehouseId)?.name||"所属仓库";
  const firstCategoryId = item?.category_id || categories[0]?.id;
  const claimAccess=item?.claim_access??"open";
  const claimUserIds=JSON.parse(item?.claim_user_ids??"[]");
  const subcategories = warehouseSubcategories.filter(row=>row.category_id===firstCategoryId).map(row=>[row.id,row.name]);
  openModal(`<div class="modal-header"><div><h2>${item ? "编辑物品" : "新增物品"}</h2><p>${crossWarehouse?"档案属于"+escapeHTML(itemWarehouse)+"。调整当前分仓数量请使用分仓盘点。":"维护分类、库存和安全库存"}</p></div><button class="modal-close" data-action="close-modal">${icon("x", "icon-sm")}</button></div>
    <div class="field-grid"><div class="field"><label>所属大类</label><select class="input" id="item-category">${categories.map((data) => `<option value="${data.id}" ${data.id === firstCategoryId ? "selected" : ""}>${escapeHTML(data.name)}</option>`).join("")}</select></div><div class="field"><label>所属小类</label><select class="input" id="item-subcategory">${subcategories.map(([id,name]) => `<option value="${id}" ${Number(id) === Number(item?.subcategory_id) ? "selected" : ""}>${escapeHTML(name)}</option>`).join("")}</select></div></div>
    <div class="field-grid"><div class="field"><label>物品名称</label><input class="input" id="item-name" value="${escapeHTML(item?.name || "")}" placeholder="例如：黑色签字笔"></div><div class="field"><label>SKU</label><input class="input" id="item-sku" value="${escapeHTML(item?.sku || "")}" placeholder="可选"></div></div>
    <div class="field-grid"><div class="field"><label>${escapeHTML(itemWarehouse)}库存</label><input class="input" id="item-stock" ${crossWarehouse?"readonly":""} type="number" min="0" value="${item?.stock ?? 0}"></div><div class="field"><label>安全库存</label><input class="input" id="item-safety" type="number" min="0" value="${item?.safety_stock ?? 0}"></div></div>
    ${item ? `<div class="field"><label for="stock-adjustment-reason">库存调整原因</label><input class="input" id="stock-adjustment-reason" maxlength="500" placeholder="库存数量发生变化时必填"></div>` : ""}<div class="field"><label>计量单位</label><input class="input" id="item-unit" value="${escapeHTML(item?.unit || "个")}"></div>
    <fieldset class="item-access-settings"><legend>员工领用权限</legend>
      <label class="field">领用范围<select class="input" id="item-claim-access">${Object.entries(itemClaimAccessLabels).map(([value,label])=>`<option value="${value}" ${claimAccess===value?"selected":""}>${label}</option>`).join("")}</select></label>
      <label class="field" id="item-claim-recipients" ${claimAccess==="restricted"?"":"hidden"}>指定员工的钉钉 UserID<textarea class="input" id="item-claim-user-ids" rows="3" placeholder="每行一个 UserID">${escapeHTML(claimUserIds.join("\n"))}</textarea></label>
      <p class="muted">所属大类须已开放领用。保存后，扫码和提交领用均按此设置校验。</p>
    </fieldset>
    <div class="modal-footer catalog-form-footer">${removable?`<button class="button button-ghost action-danger catalog-delete" data-action="choose-item-delete" data-id="${item.id}">停用物品</button>`:""}<button class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" data-action="save-item" data-id="${item?.id || ""}" data-stock="${item?.stock ?? ""}" data-warehouse-id="${item?.warehouse_id ?? selectedCatalogWarehouseId()}">${icon("check", "icon-sm")}保存物品</button></div>`);
}

function canDeleteInventoryItem(item) {
  return Number(item.item_active??item.active??1)===1;
}

function canWriteItemDeletion() {
  return adminPermission("inventory") && (!state.data.referenceOnly || state.data.metadataEditable);
}

function itemDeletionRequest(ids,commit) {
  return api("/api/items/deletion",{method:"POST",body:JSON.stringify({ids,commit})});
}

function showItemDeletion(rows,deleted=0) {
  const ready=rows.filter(row=>row.eligible);
  const blocked=rows.filter(row=>!row.eligible);
  const warehouseName=id=>escapeHTML(state.data.warehouses?.find(row=>row.id===id)?.name || `仓库 #${id}`);
  const itemName=row=>escapeHTML(row.name || `物品 #${row.id}`);
  openModal(`<div class="modal-header"><h2>${deleted?"删除结果":"删除物品"}</h2></div>
    ${deleted?`<p>已删除 ${deleted} 项，${blocked.length} 项待处理。</p>`:""}
    ${ready.length?`<section class="item-deletion-group"><h3>可删除（${ready.length}）</h3><p class="muted">删除后物品将停用，历史记录会保留。</p><ul>${ready.map(row=>`<li>${itemName(row)}</li>`).join("")}</ul></section>`:""}
    ${blocked.length?`<section class="item-deletion-group"><h3>待处理（${blocked.length}）</h3>
      ${blocked.map(row=>`<div class="item-deletion-block"><strong>${itemName(row)}</strong><ul>
      ${row.reason?`<li>${escapeHTML(row.reason)}</li>`:""}
      ${(row.stock||[]).map(stock=>`<li>${warehouseName(stock.warehouse_id)} · 库存 ${stock.quantity} ${escapeHTML(row.unit||"")}
        <button class="button button-ghost button-small" data-action="record-warehouse-count" data-id="${row.id}" data-warehouse="${stock.warehouse_id}">库存调整</button></li>`).join("")}
      ${(row.replenishments||[]).map(doc=>`<li>待补货 #${doc.id} · ${warehouseName(doc.warehouse_id)}
        <button class="button button-ghost button-small" data-action="item-replenishment" data-id="${row.id}" data-warehouse="${doc.warehouse_id}">查看待补货</button></li>`).join("")}
      ${(row.requests||[]).map(id=>`<li>待确认申领 #${id}${adminPermission("review")?`
        <button class="button button-ghost button-small" data-action="view-delete-blocking-request" data-id="${id}">查看待确认</button>`:""}</li>`).join("")}
      </ul></div>`).join("")}</section>`:""}
    <div class="modal-footer"><button class="button button-secondary" data-action="close-modal">${ready.length?"取消":"关闭"}</button>
    ${ready.length?`<button class="button button-primary action-danger" data-action="delete-item-confirm" data-ids="${ready.map(row=>row.id).join(",")}">确认删除${rows.length>1?` ${ready.length} 项`:""}</button>`:""}</div>`,true);
  modalRoot.itemDeletionRows=blocked;
}

function categoryModal(kind, row = null, parent = null) {
  const label=kind==="category" ? "大类" : "小类";
  const editable=!state.data.referenceOnly;
  const warehouseId=row?.warehouse_id ?? parent?.warehouse_id ?? selectedCatalogWarehouseId();
  const warehouse=state.data.warehouses?.find(entry=>entry.id===warehouseId);
  const showQrChoice=kind==="category" && (!row || row.generate_claim_qr===0);
  openModal(`<form id="catalog-form" class="catalog-form" data-kind="${kind}" data-id="${row?.id||""}" data-parent-id="${parent?.id||""}" data-warehouse-id="${warehouseId}">
    <div class="modal-header"><div><h2>${row?"编辑":"新增"}${label}</h2>${parent?`<p>所属大类 · ${escapeHTML(parent.name)}</p>`:""}</div><button type="button" class="modal-close" aria-label="关闭" data-action="close-modal">${icon("x","icon-sm")}</button></div>
    <div class="field-grid catalog-form-fields"><label class="field">名称<input class="input" id="catalog-name" name="name" maxlength="80" value="${escapeHTML(row?.name||"")}" required></label>
    <label class="field">显示顺序<input class="input" id="catalog-order" name="sortOrder" type="number" step="1" value="${row?.sort_order??0}" required><small>数字越小越靠前</small></label></div>
    ${kind==="category" && !warehouseId ? `<label class="field">所属仓库<select class="input" name="warehouseId" required><option value="">请选择仓库</option>${inventoryWarehouseOptions(null)}</select></label>` : ""}
    ${showQrChoice ? `<label class="catalog-access"><span><strong>${row?"生成申领二维码":"同时生成申领二维码"}</strong><small>${warehouse?"出库仓库为"+escapeHTML(warehouse.name)+"。":"按所属仓库出库。"}${row?"保存后可在「领用二维码」查看。":"取消勾选只建大类，以后可在编辑时生成。"}</small></span><input name="generateClaimQr" type="checkbox" ${row?"":"checked"}></label>` : ""}
    ${kind==="category" ? `<label class="catalog-access"><span><strong>开放员工领用</strong><small>关闭时员工不能申领，已生成的二维码也暂不可用。</small></span><input name="employeeVisible" type="checkbox" ${row?.employee_visible?"checked":""}></label>` : ""}
    <p class="catalog-form-error" role="alert" hidden></p>
    <div class="modal-footer catalog-form-footer">${row&&editable?`<button type="button" class="button button-ghost action-danger catalog-delete" data-action="delete-catalog">删除${label}</button>`:""}
      <button type="button" class="button button-secondary" data-action="close-modal">取消</button><button type="submit" class="button button-primary" data-catalog-save ${editable?"":"disabled"}>保存${label}</button></div>
    ${row&&editable?`<div class="catalog-delete-confirm" hidden><p>确定删除「${escapeHTML(row.name)}」？</p><p>该${label}下的物品将停止领用${kind==="category"?"，关联二维码将删除":""}。库存数量和历史单据会保留。</p><div><button type="button" class="button button-secondary button-small" data-action="cancel-catalog-delete">返回编辑</button><button type="button" class="button button-primary button-small" data-action="delete-catalog-confirm">确认删除</button></div></div>`:""}
  </form>`);
  document.querySelector("#catalog-name").focus({preventScroll:true});
}

function showCatalogError(form,message) {
  const error=form.querySelector(".catalog-form-error");
  error.textContent=message;
  error.hidden=!message;
}

function claimDeleteModal(rows) {
  state.claimDeleteEntries=rows.map(row=>({id:row.id,revision:row.revision??0}));
  const canReturn=rows.every(row=>row.warehouse_id);
  openModal(`<div class="modal-header"><h2>${rows.length===1?"删除领用记录":"批量删除领用记录"}</h2></div>
    <div class="form-stack"><p>将删除 ${rows.length} 条领用明细，并保留操作日志。</p>
      <ul class="claim-delete-list">${rows.map(row=>`<li>#${row.id} · ${escapeHTML(row.item_name)} · ${row.quantity} ${escapeHTML(row.unit)}</li>`).join("")}</ul>
      <label class="field">删除原因<input class="input" id="claim-delete-reason" maxlength="500" placeholder="例如 误录"></label>
      <label class="claim-delete-stock"><input id="claim-delete-stock" type="checkbox" ${canReturn?"":"disabled"}>同时将数量退回原出库仓</label>
      <small class="muted">${canReturn?"仅在物品未实际领走或已经归还时勾选。":"所选记录有未登记出库仓的明细，无法退回库存。"}</small>
    </div><div class="modal-footer"><button type="button" class="button button-secondary" data-action="close-modal">取消</button>
    <button type="button" class="button button-danger" data-action="confirm-claim-delete">确认删除</button></div>`);
}

function editClaimModal(row) {
  openModal(`<div class="modal-header"><div><h2>修改领用数量</h2><p>修改会同步调整库存并记录操作日志</p></div><button class="modal-close" data-action="close-modal">${icon("x", "icon-sm")}</button></div><div class="field"><label>领用记录</label><div class="input" style="display:flex;align-items:center">${escapeHTML(row.user_name)} · ${escapeHTML(row.item_name)}</div></div><div class="field"><label>新数量</label><input class="input" id="claim-edit-quantity" type="number" min="1" value="${row.quantity}"></div><div class="field"><label for="claim-edit-reason">修改原因</label><input class="input" id="claim-edit-reason" maxlength="500"></div><div class="modal-footer"><button class="button button-secondary" data-action="close-modal">取消</button><button class="button button-primary" data-action="save-claim" data-id="${row.id}" data-revision="${row.revision || 0}">${icon("check", "icon-sm")}保存修改</button></div>`);
}

function importIssues(errors) {
  if (!errors.length) return "";
  return `<section class="import-errors" role="alert"><strong>请修正以下问题后再导入</strong>
    <ul>${errors.map(message=>`<li>${escapeHTML(message)}</li>`).join("")}</ul></section>`;
}

function importPreviewModal(rows,errors,goBack=null,reviewRecognition=null) {
  const isUnchanged=row=>row.stock!==null && row.expectedWarehouseStock===row.stock;
  const errorLines=new Set(errors.map(message=>Number(message.match(/第 (\d+) 行/)?.[1])).filter(Number.isSafeInteger));
  const needsAttention=row=>errorLines.has(Number(row.line))||row.stock===null||(row.needsRestoration&&!row.restoreInactive);
  const pending=rows.filter(needsAttention);
  const valid=rows.filter(row=>!needsAttention(row));
  const additions=valid.filter(row=>row.expectedItemId===null);
  const unchanged=valid.filter(isUnchanged);
  const changes=valid.filter(row=>row.expectedItemId!==null&&!isUnchanged(row));
  const counts=new Map();
  for (const row of rows) counts.set(row.warehouseName,(counts.get(row.warehouseName)||0)+1);
  const summary=[...counts].map(([name,count])=>(name||"仓库待确认")+" "+count+" 项").join(" · ");
  const entries=list=>list.map(row=>`<tr><td>${row.line}</td><td><strong>${escapeHTML(row.name)}</strong>
      <small class="muted">${escapeHTML(row.category+" / "+row.subcategory)}${row.recognition?` · ${escapeHTML(row.recognition)}`:""}</small></td>
    <td>${escapeHTML(row.previewSku)}</td><td>${escapeHTML(row.warehouseName)}
      ${row.previewRegisteredWarehouse?`<small class="muted">档案位置：${escapeHTML(row.previewRegisteredWarehouse)}</small>`:""}</td><td>${row.expectedWarehouseStock??"新增"}</td>
    <td><strong>${row.stock==null?"待填写":row.stock}</strong> ${escapeHTML(row.previewUnit)}</td></tr>`).join("");
  const table=list=>`<div class="table-wrap import-preview-table"><table><thead><tr><th>行号</th><th>物品 / 分类</th><th>SKU</th>
      <th>记账仓库</th><th>原数量</th><th>更新后数量</th></tr></thead><tbody>${entries(list)}</tbody></table></div>`;
  const section=(title,list,expanded)=>list.length?`<details class="import-result-section" ${expanded?"open":""}><summary>${title} · ${list.length} 项</summary>${table(list)}</details>`:"";
  openModal(`<div class="modal-header"><div><h2>导入预览</h2>
    <p>${escapeHTML(summary)}${summary?" · ":""}按表内数量更新</p></div>
    <button class="modal-close" data-action="close-modal" aria-label="关闭">${icon("x","icon-sm")}</button></div>
    ${importIssues(errors)}
    ${section("待确认",pending,true)}
    ${section("数量变化",changes,!pending.length)}
    ${section("新增物品",additions,!pending.length&&!changes.length)}
    ${section("数量不变",unchanged,false)}
    <div class="modal-footer">${errors.length?'<button class="button button-secondary" data-action="export-import-issues">下载错误清单</button>':""}
    ${reviewRecognition?'<button class="button button-secondary" data-action="review-import-recognition">核对分类和单位</button>':""}
    ${rows.length?'<button class="button button-secondary" data-action="edit-import-quantities">在线修改数量</button>':""}
    ${rows.some(row=>row.needsRestoration&&!row.restoreInactive)?'<button class="button button-secondary" data-action="restore-import-items">恢复所列停用物品并预览</button>':""}
    <button class="button button-secondary" data-action="back-to-inventory-import">${goBack?"返回修改":"返回导入"}</button>
    <button class="button button-blue" data-action="confirm-import" ${errors.length||!rows.length?"disabled":""}>${icon("upload","icon-sm")}确认导入</button></div>`,true);
  modalRoot.importRows=rows;
  modalRoot.importErrors=errors;
  modalRoot.inventoryImportBack=goBack||(()=>inventoryImportModal("full"));
  modalRoot.reviewImportRecognition=reviewRecognition;
}

function downloadCSV(filename, headers, rows) {
  const cell = (value) => {
    const text=String(value??"");
    const safe=typeof value==="string" && /^\s*[=+@-]/.test(text) ? "'"+text : text;
    return `"${safe.replaceAll('"','""')}"`;
  };
  const csv = "\ufeff" + [headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
  downloadFile(filename,new Blob([csv],{type:"text/csv;charset=utf-8"}));
}

function downloadFile(filename,blob) {
  const url=URL.createObjectURL(blob);
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click(); URL.revokeObjectURL(url);
}

function operationExportButton(kind,label,count) {
  return `<button type="button" class="button button-secondary button-small" data-action="export-operations"
    data-export-kind="${kind}" ${count?"":"disabled"}>${label}</button>`;
}

function exportOperations(kind) {
  const items=new Map(state.data.inventory.map(item=>[item.id,item]));
  const warehouses=new Map((state.data.warehouses||[]).map(warehouse=>[warehouse.id,warehouse]));
  const warehouseFields=id=>{
    const warehouse=warehouses.get(id);
    return [warehouse?.name,warehouse?.address];
  };
  const stockFields=id=>[items.get(id)?.name||"已归档物品",items.get(id)?.sku,items.get(id)?.unit];
  let headers,rows,title;
  if (kind==="transfer-advice") {
    title="调拨建议";
    headers=["物品","SKU","单位","调出仓库","调出仓地址","调入仓库","调入仓地址","调出仓可用量","建议调拨数量"];
    rows=officeTransferGroups().flatMap(({warehouse,rows})=>rows.map(({item,available,quantity})=>
      [...stockFields(item.id),...warehouseFields(warehouse.id),...warehouseFields(1),available,quantity]));
  } else if (kind==="transfer-detail") {
    const {lines,invalid}=takeTransferLines();
    const sourceId=Number(modalRoot.querySelector("#transfer-source").value);
    if (invalid || sourceId<=1) return toast("请检查调拨仓库和数量");
    title="调拨明细";
    headers=["物品","SKU","单位","调出仓库","调出仓地址","调入仓库","调入仓地址","拟调拨数量"];
    rows=lines.map(({itemId,quantity})=>[...stockFields(itemId),...warehouseFields(sourceId),...warehouseFields(1),quantity]);
  } else if (kind==="transfer-history") {
    title="调拨记录";
    headers=["记录号","物品","SKU","单位","调出仓库","调入仓库","实际调拨数量","操作人","调拨时间"];
    rows=officeTransferHistoryRows().map(row=>[row.id,...stockFields(row.item_id),row.source_name,row.destination_name,row.quantity,row.actor_name,formatTime(row.created_at)]);
  } else if (kind==="replenishment-receipts") {
    title="入库记录";
    headers=["补货单号","物品","SKU","单位","实际入库数量","入库仓库","入库仓地址","操作人","入库时间"];
    rows=replenishmentReceiptRows().map(row=>[row.id,row.item_name,items.get(row.item_id)?.sku,row.unit,row.quantity,row.warehouse_name,row.warehouse_address,
      row.completed_by_name,formatTime(row.updated_at)]);
  } else {
    const details=kind==="replenishment-detail";
    title=details?"补货明细":"补货建议";
    headers=["补货单号","物品","SKU","单位","建议仓库","建议仓地址","账面库存","预占库存","安全库存","建议补货数量"];
    if (details) headers.push("拟入库数量","拟入库仓库","拟入库仓地址","状态");
    rows=replenishmentRows().map(row=>{
      const targetWarehouse=row.target_warehouse_id??1;
      const suggestion=[row.id,row.item_name,items.get(row.item_id)?.sku,row.unit,...warehouseFields(targetWarehouse),row.stock,row.held??0,row.safety_stock,row.suggested_quantity];
      if (!details) return suggestion;
      return [...suggestion,row.quantity,...warehouseFields(state.replenishmentWarehouses?.get(row.id)??targetWarehouse),row.status==="ordered"?"已订货":"待补货"];
    });
  }
  if (!rows.length) return toast("当前没有可导出的记录");
  downloadCSV(`领物台-${title}-${localDate()}.csv`,headers,rows);
  return toast(`${title}已导出`);
}

function exportInventory(items = state.data.inventory.filter((item)=>matchesStockFilter(item,"")),warehouse=null) {
  const headers=["大类","小类","物品名称","SKU","计量单位","当前库存","安全库存","库存位置"];
  const byItem=warehouse?inventoryBalancesByItem():null;
  if (warehouse) headers.push("筛选仓库","本仓库存");
  const rows=items.map(item=>{
    const fields=[item.category_name,item.subcategory_name,item.name,item.sku||"",item.unit,item.stock,item.safety_stock,inventoryWarehouseName(item)];
    if (warehouse) {
      const balance=inventoryBalanceAt(inventoryBalances(item,byItem),warehouse);
      fields.push(warehouse.name,balance.stock_recorded===0?"待盘点":balance.quantity);
    }
    return fields;
  });
  downloadCSV("领物台-库存明细.csv",headers,rows);
  toast("库存明细已导出");
}

async function exportClaims() {
  const params = new URLSearchParams({ ...state.claimFilters, grouped:"1",all:"1" });
  const { rows } = await api("/api/claims?" + params);
  downloadClaimRows(rows);
}

function downloadClaimRows(rows) {
  downloadCSV("领物台-领用记录.csv", ["单号","申请人","部门ID","部门","出库仓库","仓库地址","大类","小类","物品","数量","单位","时间","状态","用途说明","修改原因"], rows.map((row) => [row.id,row.user_name,row.department_id,row.department_name,row.warehouse_name,row.warehouse_address,row.category_name,row.subcategory_name,row.item_name,row.quantity,row.unit,row.created_at,row.status,row.note,row.change_reason]));
  toast("领用记录已导出");
}

function exportDepartments() {
  downloadCSV("领物台-部门统计.csv", ["部门","员工数","历史领用数量"], state.data.departments.map((row) => [row.department_name,row.employees,row.total]));
  toast("部门统计已导出");
}

let excelLibrary;
function loadExcelLibrary() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  excelLibrary ||= new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="/assets/exceljs.js?v=43";
    script.onload=()=>window.ExcelJS?resolve(window.ExcelJS):reject(new Error("Excel 组件未能加载"));
    script.onerror=()=>reject(new Error("Excel 组件加载失败，请重试"));
    document.head.append(script);
  }).catch(error=>{excelLibrary=null;throw error;});
  return excelLibrary;
}



function inventorySheet(workbook,name,headers,widths) {
  const sheet=workbook.addWorksheet(name,{views:[{state:"frozen",ySplit:1}]});
  widths.forEach((width,index)=>{
    const column=sheet.getColumn(index+1);
    column.width=width;
    column.font={name:"Helvetica Neue",size:10};
  });
  const header=sheet.addRow(headers);
  header.height=24;
  header.font={name:"Helvetica Neue",size:10,bold:true,color:{argb:"FFFFFFFF"}};
  header.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF21466F"}};
  header.alignment={vertical:"middle"};
  return sheet;
}

async function downloadTemplate() {
  const [Excel,catalog]=await Promise.all([loadExcelLibrary(),api("/api/bootstrap")]);
  const workbook=new Excel.Workbook();
  const entry=inventorySheet(workbook,"库存导入",["大类","小类","物品名称","SKU（可留空）","计量单位","库存数量","安全库存","记账仓库"],[20,20,30,25,12,18,12,24]);
  entry.getColumn(4).numFmt="@";
  entry.getColumn(6).numFmt="0";
  entry.getColumn(7).numFmt="0";
  entry.getCell("D1").note="留空时沿用现有 SKU；物品没有 SKU 时由系统生成。";
  entry.getCell("H1").note="选择该行记账仓库。留空时使用导入窗口选择的仓库。";
  const availableWarehouses=(catalog.warehouses||[]).map(row=>row.name);
  if (availableWarehouses.length) entry.dataValidations.add("H2:H201",{
    type:"list",allowBlank:true,formulae:['"'+availableWarehouses.join(",")+'"'],
    showErrorMessage:true,errorStyle:"stop",errorTitle:"仓库名称有误",error:"请从下拉框选择仓库。"
  });
  addInventoryCatalogGuide(workbook,catalog);
  return writeInventoryWorkbook(workbook,"库存导入模板");
}

function guideSection(sheet,title,headers,rows) {
  sheet.addRow([]);
  const band=sheet.addRow([title]);
  band.height=22;
  band.font={name:"Helvetica Neue",size:11,bold:true,color:{argb:"FF21466F"}};
  band.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFE8F1FC"}};
  const header=sheet.addRow(headers);
  header.font={name:"Helvetica Neue",size:10,bold:true,color:{argb:"FF21466F"}};
  for (const values of rows) sheet.addRow(values);
}

function addInventoryCatalogGuide(workbook,catalog,defaults=null) {
  const guide=inventorySheet(workbook,"表2-分类说明",["字段","填写要求","留空时","填写示例","核对规则"],[25,23,26,24,57]);
  const fields=[
    ["物品名称","必填","跳过全空行","签字笔 0.5mm","规格写进名称，便于区分同类物品。"],
    ["库存数量","必填","视为漏填","20","填写该仓更新后的数量。已有物品按此覆盖，新物品按此建档。0 表示该仓无库存。"],
    ["大类和小类",defaults?.autoDetect?"自动识别":defaults?"网页已设置":"必填",
      defaults?.autoDetect?"识别不确定时在网页核对":defaults?defaults.category+" / "+defaults.subcategory:"视为漏填","办公用品 / 办公文具","下方列出了当前可用分类。"],
    ["计量单位",defaults?.autoDetect?"自动识别":defaults?"网页设置新物品默认单位":"选填",
      defaults?.autoDetect?"不确定时在网页核对":defaults?defaults.unit:"旧物品沿用，新物品按「个」","支、包、盒","已有单位保持原值，空白单位可补录。"],
    ["记账仓库",defaults?"网页已设置":"下拉选择",defaults?defaults.warehouse:"使用导入窗口选择的仓库","行政办公室","只有该仓的数量会更新。"],
    ["安全库存",defaults?"网页已设置":"选填",defaults?defaults.safety:"旧物品沿用，新物品为 0","5","只用于新物品建档。"],
    ["SKU",defaults?"自动生成":"选填","已有编号沿用；其余自动生成","OFF-001",defaults?"简化模板无需填写编号。":"新增物品没有现成编号时留空即可。"]
  ];
  for (const row of fields) {
    const line=guide.addRow(row);
    line.height=32;
    line.alignment={vertical:"middle",wrapText:true};
  }

  const warehouses=catalog.warehouses||[];
  guideSection(guide,"仓库地址",["下拉值","详细地址"],warehouses.map(row=>[row.name,row.address||"未登记"]));

  const warehouseId=warehouses.find(row=>row.name===defaults?.warehouse)?.id;
  const warehouseName=defaults?.warehouse||"全部仓库";
  const active=catalog.inventory.filter(item=>Number(item.active??1)===1 && (!warehouseId || (item.warehouse_id??1)===warehouseId));
  const categories=catalog.categories.filter(row=>!warehouseId || (row.warehouse_id??1)===warehouseId).flatMap(category=>{
    const subcategories=catalog.subcategories.filter(sub=>sub.category_id===category.id && (!warehouseId || (sub.warehouse_id??1)===warehouseId));
    const visibility=warehouses.find(row=>row.id===category.warehouse_id)?.name||"未登记";
    if (!subcategories.length) return [[category.name,"",visibility,0,"该大类暂无小类，请先创建小类"]];
    return subcategories.map(sub=>{
      const items=active.filter(item=>item.subcategory_id===sub.id);
      return [category.name,sub.name,visibility,items.length,items.slice(0,3).map(item=>item.name).join("、")||"暂无在用物品"];
    });
  });
  guideSection(guide,"分类对照 · "+warehouseName+" · "+localDate()+" 下载时更新",["大类","小类","记账仓库","在用物品数","已有物品示例"],categories);
}

async function writeInventoryWorkbook(workbook,name) {
  const bytes=await workbook.xlsx.writeBuffer();
  downloadFile(`领物台-${name}.xlsx`,new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
}

function readQuickImportSettings() {
  const selected=id=>modalRoot.querySelector("#"+id)?.value;
  const categoryId=Number(selected("import-default-category"));
  const subcategoryId=Number(selected("import-default-subcategory"));
  const warehouseId=Number(selected("import-default-warehouse"));
  const unit=selected("import-default-unit")?.trim()||"";
  const safetyInput=selected("import-default-safety");
  const safety=Number(safetyInput);
  const autoDetect=Boolean(modalRoot.querySelector("#import-auto-detect")?.checked);
  if ((!autoDetect&&(!categoryId||!subcategoryId||!unit))||!warehouseId||!safetyInput||!Number.isSafeInteger(safety)||safety<0)
    throw new Error("请先选择分类、仓库并填写整批计量单位和安全库存");
  return {categoryId,subcategoryId,warehouseId,unit,safety,autoDetect};
}

function resolveQuickImportDefaults(settings,catalog) {
  const category=catalog.categories.find(row=>row.id===settings.categoryId);
  const sub=catalog.subcategories.find(row=>row.id===settings.subcategoryId&&row.category_id===settings.categoryId);
  const warehouse=catalog.warehouses.find(row=>row.id===settings.warehouseId);
  if (!warehouse||(!settings.autoDetect&&(!category||!sub))) throw new Error("分类或仓库已有变化，请重新打开导入窗口");
  if (settings.autoDetect) return {category:"",subcategory:"",warehouse:warehouse.name,unit:"",safety:settings.safety,
    safetyStock:String(settings.safety),autoDetect:true};
  return {category:category.name,subcategory:sub.name,warehouse:warehouse.name,unit:settings.unit,safety:settings.safety,safetyStock:String(settings.safety)};
}

async function downloadQuickInventoryTemplate() {
  const settings=readQuickImportSettings();
  const [Excel,catalog]=await Promise.all([loadExcelLibrary(),api("/api/bootstrap")]);
  const defaults=resolveQuickImportDefaults(settings,catalog);
  rememberImportDefaults(settings);
  const workbook=new Excel.Workbook();
  const input=inventorySheet(workbook,"批量更新",["物品名称","库存数量"],[36,18]);
  input.getColumn(1).numFmt="@";
  input.getColumn(2).numFmt="0";
  input.getCell("B1").note="填写所选仓更新后的数量，填 0 表示该仓无库存。";
  input.dataValidations.add("B2:B201",{type:"whole",operator:"greaterThanOrEqual",formulae:[0],allowBlank:true,
    showErrorMessage:true,errorStyle:"stop",errorTitle:"库存数量格式有误",error:"请输入 0 或正整数。"});
  addInventoryCatalogGuide(workbook,catalog,defaults);
  const metadata=workbook.addWorksheet("批次设置",{state:"veryHidden"});
  metadata.addRow([defaults.category,defaults.subcategory,defaults.warehouse,defaults.unit,defaults.safety,2,defaults.autoDetect?1:0]);
  return writeInventoryWorkbook(workbook,"批量更新模板");
}

async function downloadWarehouseCountTemplate() {
  const warehouseId=Number(modalRoot.querySelector("#import-count-warehouse")?.value);
  const [Excel,catalog]=await Promise.all([loadExcelLibrary(),api("/api/bootstrap")]);
  const warehouse=catalog.warehouses.find(row=>row.id===warehouseId);
  if (!warehouse) return toast("请选择盘点仓库");
  const active=countableInventory(catalog,warehouseId);
  const balances=(catalog.inventoryWarehouseBalances||[]).filter(row=>row.warehouse_id===warehouseId&&active.has(row.item_id));
  if (!balances.length) return toast("该仓库暂无可盘点的物品");
  const workbook=new Excel.Workbook();
  const sheet=inventorySheet(workbook,"分仓盘点",["物品","SKU","单位","","账面库存","实盘数量","物品编号","快照数量","已登账"],[30,21,12,24,18,17,12,12,12]);
  sheet.getCell("F1").note="留空跳过；0 表示实盘为零。每次最多提交 200 项。";
  for (const column of [4,7,8,9]) sheet.getColumn(column).hidden=true;
  sheet.getColumn(2).numFmt="@";
  sheet.getColumn(6).numFmt="0";
  sheet.getColumn(6).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFE8F1FC"}};
  sheet.dataValidations.add("F2:F"+(balances.length+1),{type:"whole",operator:"greaterThanOrEqual",formulae:[0],allowBlank:true,showErrorMessage:true,errorStyle:"stop"});
  for (const balance of balances) {
    const item=active.get(balance.item_id);
    sheet.addRow([item.name,item.sku,item.unit,null,balance.stock_recorded===0?"待盘点":balance.quantity,null,
      item.id,balance.quantity,Number(balance.stock_recorded??1)]);
  }
  const guide=inventorySheet(workbook,"表2-填写说明",["字段","填写要求","示例","说明"],[24,24,26,62]);
  guide.addRows([
    ["盘点仓库","已选定",warehouse.name,warehouse.address||"地址未登记"],
    ["实盘数量","只填写需要更新的行","18","填现场清点数量，单位以物品行显示为准。"],
    ["实盘数量留空","跳过该行","留空","只填写本次盘点的物品，其余库存沿用。"],
    ["实盘数量填 0","登记为零","0","用于确认现场确实没有库存。"],
    ["账面库存","自动带出","待盘点","模板下载时的账面数量。若系统库存变化，上传后会提示重新核对。"],
    ["物品编号","系统用于匹配","","保持表格的隐藏编号和快照列。"]
  ]);
  for (let row=2;row<=guide.rowCount;row++) {
    guide.getRow(row).height=32;
    guide.getRow(row).alignment={vertical:"middle",wrapText:true};
  }
  const metadata=workbook.addWorksheet("盘点设置",{state:"veryHidden"});
  metadata.addRow([warehouseId,warehouse.name,1]);
  return writeInventoryWorkbook(workbook,warehouse.name+"-分仓盘点");
}

function parseWarehouseCountSheet(workbook,sheet) {
  const settings=workbook.getWorksheet("盘点设置");
  const warehouseId=Number(settings?.getCell("A1").value);
  const errors=[];
  const rows=[];
  if (!warehouseId||settings?.getCell("C1").value!==1) return {type:"count",rows,errors:["请使用领物台下载的盘点模板"]};
  sheet.eachRow((row,line)=>{
    if (line===1 || !row.getCell(6).text.trim()) return;
    const quantity=Number(row.getCell(6).text);
    const itemId=row.getCell(7).value;
    const expected=row.getCell(8).value;
    const recorded=row.getCell(9).value;
    if (!Number.isSafeInteger(itemId)||itemId<1||!Number.isSafeInteger(expected)||![0,1].includes(recorded)||
        !Number.isSafeInteger(quantity)||quantity<0)
      errors.push(`第 ${line} 行缺少物品编号或实盘数量格式有误`);
    else rows.push({itemId,expected,recorded:Boolean(recorded),quantity,line,
      name:row.getCell(1).text.trim(),sku:row.getCell(2).text.trim(),unit:row.getCell(3).text.trim()});
  });
  if (rows.length>200) errors.push("每次最多提交 200 项盘点");
  if (new Set(rows.map(row=>row.itemId)).size!==rows.length) errors.push("盘点表包含重复物品");
  if (!rows.length&&!errors.length) errors.push("请至少填写一项实盘数量");
  return {type:"count",warehouseId,rows,errors};
}

async function parseInventoryWorkbook(file,mode,readDefaults,autoDetect) {
  const Excel=await loadExcelLibrary();
  const workbook=new Excel.Workbook();
  try { await workbook.xlsx.load(await file.arrayBuffer()); }
  catch { throw new Error("无法读取 Excel，请使用有效的 .xlsx 文件"); }
  const sheet=workbook.worksheets[0];
  if (sheet?.name==="分仓盘点") {
    if (mode!=="count") throw new Error("这是分仓盘点模板，请切换到「分仓盘点」后上传");
    return parseWarehouseCountSheet(workbook,sheet);
  }
  if (mode==="count") throw new Error("请上传从「分仓盘点」下载的 Excel 模板");
  const quickSheet=["批量新增","批量更新"].includes(sheet?.name);
  if (mode==="full" && quickSheet) throw new Error("这是简化模板，请切换到「批量更新」后上传");
  const metadata=quickSheet?workbook.getWorksheet("批次设置"):null;
  if (metadata && ![1,2].includes(metadata.getCell("F1").value))
    return {rows:[],errors:["请使用领物台下载的批量更新模板"]};
  const templateAuto=Boolean(metadata&&(autoDetect||metadata.getCell("G1").value===1));
  const defaults=metadata?{category:templateAuto?"":metadata.getCell("A1").text,subcategory:templateAuto?"":metadata.getCell("B1").text,
    warehouse:metadata.getCell("C1").text,unit:metadata.getCell("D1").text,safetyStock:metadata.getCell("E1").text,autoDetect:templateAuto}:
    mode==="new"?readDefaults():null;
  if (!sheet) return {rows:[],errors:["工作簿中没有库存导入表"]};
  const headers=Array.from({length:sheet.getRow(1).cellCount},(_,index)=>sheet.getCell(1,index+1).text);
  const entries=[];
  sheet.eachRow((row,number)=>{
    if (number===1 || entries.length>200) return;
    const cells=headers.map((_,index)=>row.getCell(index+1).text);
    for (let index=headers.length+1;index<=row.cellCount;index++) cells.push(row.getCell(index).text);
    if (cells.some(cell=>cell.trim())) entries.push({cells,line:number});
  });
  return {...parseInventoryRows(headers,entries,[],defaults),templateWarehouse:metadata?defaults.warehouse:null};
}

function parseCSV(text,defaults=null) {
  const entries=[];
  let cells=[],value="",quoted=false,line=1,rowLine=1;
  const keepRow=()=>{
    cells.push(value);
    if (cells.some(cell=>cell.trim())) entries.push({cells,line:rowLine});
    cells=[]; value="";
  };
  for (let index=0;index<text.length;index++) {
    const char=text[index];
    const next=text[index+1];
    if (quoted && char==='"' && next==='"') { value+='"'; index++; }
    else if (char==='"') quoted=!quoted;
    else if (char==="," && !quoted) { cells.push(value); value=""; }
    else if (char==="\r" || char==="\n") {
      if (char==="\r" && next==="\n") index++;
      if (quoted) value+="\n";
      else { keepRow(); rowLine=line+1; }
      line++;
    } else value+=char;
  }
  keepRow();
  const headers=entries.shift()?.cells||[];
  return parseInventoryRows(headers,entries,quoted?["CSV 引号未闭合"]:[],defaults);
}

function parseInventoryRows(rawHeaders,entries,errors=[],defaults=null) {
  const headers=rawHeaders.map(header=>header.trim().replace(/^\ufeff/,""));
  const index=names=>{
    const matches=headers.flatMap((header,column)=>names.includes(header)?[column]:[]);
    if (matches.length>1) errors.push(`「${names[0]}」有多个对应列，请只保留一列`);
    return matches[0]??-1;
  };
  const warehouseHeaders=["记账仓库","存放仓库","库存位置","仓库地址","位置","warehouseName","仓库位置","存放位置","storageLocation"];
  const warehouseColumns=headers.flatMap((header,column)=>warehouseHeaders.includes(header)?[column]:[]);
  const fields={
    category:index(["大类","category"]),subcategory:index(["小类","subcategory"]),name:index(defaults?["物品名称","物品","名称","name"]:["物品名称","name"]),
    sku:index(["SKU","sku","SKU（可留空）"]),unit:index(["计量单位","单位","unit"]),
    stock:index(defaults?["库存数量","当前库存","实盘数量","期初库存","期初数量","数量","stock"]:["库存数量","实盘数量"]),
    safetyStock:index(["安全库存","safetyStock","safety_stock"])
  };
  const quickColumns=[fields.name,fields.stock,fields.unit,...warehouseColumns];
  if (defaults?.autoDetect) quickColumns.push(fields.category,fields.subcategory,fields.sku,fields.safetyStock);
  if (defaults && (fields.name<0 || fields.stock<0 || headers.some((header,column)=>header && !quickColumns.includes(column))))
    return {rows:[],errors:[...errors,"批量更新需要名称、库存数量，可选单位、位置。逐行指定分类时，请使用完整模板。"]};
  if (!defaults && [fields.category,fields.subcategory,fields.name,fields.stock].some(column=>column<0))
    return {rows:[],errors:[...errors,"请使用新版完整模板，填写大类、小类、物品名称和「库存数量」。旧总库存模板请重新下载。"]};
  if (entries.length>200) return {rows:[],errors:[...errors,"每批最多 200 行"]};
  if (!entries.length) return {rows:[],errors:[...errors,"请在「库存导入」表填写至少一项物品"]};
  const rows=[];
  for (const {cells,line} of entries) {
    const value=field=>String(cells[fields[field]]??"").trim();
    const rawCategory=value("category")||defaults?.category;
    const category=({"办公用品领用":"办公用品","礼品领用":"礼品"})[rawCategory]||rawCategory;
    const subcategory=value("subcategory")||(rawCategory===defaults?.category?defaults?.subcategory:"");
    const name=value("name");
    const sku=value("sku");
    const warehouseValues=[...new Set(warehouseColumns.map(column=>String(cells[column]??"").trim()).filter(Boolean))];
    const warehouseName=warehouseValues[0]||defaults?.warehouse||"";
    if (!value("stock") && name) continue;
    const stock=Number(value("stock")||NaN);
    const safetyText=value("safetyStock")||defaults?.safetyStock||"";
    const safetyStock=safetyText===""?null:Number(safetyText);
    if (cells.slice(headers.length).some(cell=>cell.trim())) errors.push(`第 ${line} 行存在无表头数据，请检查列数或逗号`);
    else if (!name||(!defaults?.autoDetect&&(!category||!subcategory))) errors.push(`第 ${line} 行缺少必要的物品名称或分类`);
    else if (safetyText && (!/^\d+$/.test(safetyText)||!Number.isSafeInteger(safetyStock))) errors.push(`第 ${line} 行安全库存须填写非负整数`);
    else if (value("unit").length>12) errors.push(`第 ${line} 行计量单位不能超过 12 个字符`);
    else if (sku.length>80) errors.push(`第 ${line} 行 SKU 长度不能超过 80 个字符`);
    else if (warehouseValues.length>1) errors.push(`第 ${line} 行的仓库列不一致，请只保留一个记账仓库`);
    else if (warehouseName&&!inventoryWarehouseChoices().some(row=>row.name===warehouseName)) errors.push(`第 ${line} 行请从当前地区的仓库中选择`);
    else rows.push({category,subcategory,name,sku,unit:value("unit"),newUnit:defaults?.unit||"个",
      stock:/^\d+$/.test(value("stock"))&&Number.isSafeInteger(stock)?stock:null,safetyStock,warehouseName,
      explicitWarehouse:warehouseValues.length===1,
      line});
  }
  return {rows,errors,autoDetect:Boolean(defaults?.autoDetect)};
}

async function handleFile(file) {
  if (!file) return;
  const extension=file.name.split(".").pop()?.toLowerCase();
  if (!["xlsx","csv"].includes(extension)) return toast("请上传 Excel（.xlsx）或 CSV 库存表");
  const source=modalRoot.firstElementChild;
  const mode=source?.dataset.importMode;
  if (!mode) return;
  const countWarehouse=Number(modalRoot.querySelector("#import-count-warehouse")?.value);
  const warehouseId=Number(modalRoot.querySelector("#import-default-warehouse")?.value);
  const autoDetect=Boolean(modalRoot.querySelector("#import-auto-detect")?.checked);
  const text=modalRoot.querySelector("#inventory-paste")?.value;
  if (mode==="count" && extension!=="xlsx") throw new Error("分仓盘点只接受系统生成的 Excel 模板");
  let settings;
  const readDefaults=()=>{
    if (modalRoot.firstElementChild!==source) throw new Error("导入方式已切换");
    settings=readQuickImportSettings();
    return resolveQuickImportDefaults(settings,state.data);
  };
  const result=extension==="xlsx"?await parseInventoryWorkbook(file,mode,readDefaults,autoDetect):
    parseCSV(await file.text(),mode==="new"?readDefaults():null);
  if (modalRoot.firstElementChild!==source) return;
  const catalog=state.data.user.source==="preview"?state.data:await api("/api/bootstrap");
  if (modalRoot.firstElementChild!==source) return;
  state.data=catalog;
  const goBack=()=>inventoryImportModal(mode,{settings,text,autoDetect,warehouseId:mode==="count"?countWarehouse:warehouseId});
  if (result.type==="count") {
    if (result.warehouseId && result.warehouseId!==countWarehouse) throw new Error("模板仓库与当前选中的盘点仓库不一致，请核对后再上传");
    state.importCountWarehouse=countWarehouse;
    return warehouseCountPreview(result,goBack,"Excel 分仓盘点");
  }
  const selectedWarehouse=state.data.warehouses.find(row=>row.id===warehouseId)?.name;
  for (const row of result.rows) if (!row.warehouseName) row.warehouseName=selectedWarehouse;
  const defaultRows=result.rows.filter(row=>!row.explicitWarehouse).length;
  if (selectedWarehouse && result.templateWarehouse && selectedWarehouse!==result.templateWarehouse && defaultRows) {
    const alternatives=state.data.warehouses.filter(row=>[selectedWarehouse,result.templateWarehouse].includes(row.name));
    workflowModal("核对导入仓库",`<p>本次选择的是 <strong>${escapeHTML(selectedWarehouse)}</strong>，Excel 模板保存的是 <strong>${escapeHTML(result.templateWarehouse)}</strong>。</p>
      <label class="field">为未填写仓库的 ${defaultRows} 行指定记账仓库<select class="input" id="import-resolve-warehouse">
        <option value="">请选择记账仓库</option>${alternatives.map(row=>`<option value="${escapeHTML(row.name)}">${escapeHTML(row.name)}</option>`).join("")}
      </select></label><p class="muted">表中已单独填写仓库的行仍按表内位置记账。</p>`,
      "resolve-import-warehouse","",true,"继续预览");
    modalRoot.importWarehouseDraft={result,goBack};
    const back=modalRoot.querySelector('[data-action="close-modal"].button-secondary');
    back.dataset.action="back-to-inventory-import";
    back.textContent="返回导入";
    modalRoot.inventoryImportBack=goBack;
    return;
  }
  return prepareImportRecognition(result,goBack);
}

async function previewPastedInventory() {
  const source=modalRoot.firstElementChild;
  const settings=readQuickImportSettings();
  const text=modalRoot.querySelector("#inventory-paste").value;
  if (!text.trim()) return toast("请粘贴物品名称和库存数量");
  const catalog=await api("/api/bootstrap");
  if (modalRoot.firstElementChild!==source) return;
  const defaults=resolveQuickImportDefaults(settings,catalog);
  const errors=[];
  const entries=[];
  for (const [index,raw] of text.split(/\r\n?|\n/).entries()) {
    if (!raw.trim()) continue;
    const cells=(raw.includes("\t")?raw.split("\t"):raw.split(/[,，]/)).map(cell=>cell.trim());
    if (!entries.length&&["物品名称","物品"].includes(cells[0])&&["库存数量","期初库存","期初数量","数量","当前库存"].includes(cells[1])) continue;
    if (cells.length!==2) errors.push(`第 ${index+1} 行请填写两列：物品名称和库存数量`);
    else entries.push({cells,line:index+1});
  }
  const result=parseInventoryRows(["物品名称","库存数量"],entries,errors,defaults);
  if (!result.errors.length) rememberImportDefaults(settings);
  state.data=catalog;
  return prepareImportRecognition(result,()=>inventoryImportModal("new",{settings,text,autoDetect:settings.autoDetect}));
}

const importNameRules=[
  [/笔记本电脑|台式电脑|台式机|显示器/,"电子类","台"],
  [/鼠标|键盘|U盘|扩展坞|拓展坞|转接器|转接头|集线器|翻页笔/,"电子类","个"],
  [/数据线|充电线|网线/,"电子类","根"],
  [/称量纸|复印纸|打印纸|\bA[345]纸/i,"日常消耗","包"],
  [/矿泉水|饮用水/,"日常消耗","瓶"],
  [/大号电池|电池|纽扣电池/,"日常消耗","个"],
  [/签字笔|水笔|中性笔|圆珠笔|油性笔|白板笔|记号笔|荧光笔|铅笔|笔芯|替芯|修正液|固体胶/,"办公用品","支"],
  [/笔记本|记录本|记事本|便利贴/,"办公用品","本"],
  [/订书钉|订书针|回形针|粉笔/,"办公用品","盒"],
  [/胶带|双面胶|透明胶/,"办公用品","卷"],
  [/橡皮|燕尾夹|板擦|订书机|剪刀|美工刀|笔筒|计算器/,"办公用品","个"],
  [/抽纸|纸巾/,"纸品","包"],
  [/茶叶礼盒|礼品盒|礼盒/,"礼品","盒"]
];
const importCatalogAliases=new Map([
  ["黑色水笔","笔-黑笔"],["蓝色水笔","笔-蓝笔"],["红色水笔","笔-红笔"],
  ["黑色白板笔","笔-白板笔(黑)"],["蓝色白板笔","笔-白板笔(蓝)"],["红色白板笔","笔-白板笔(红)"]
]);

function prepareImportRecognition(result,goBack) {
  if (!result.autoDetect || !result.rows.length) return previewInventoryRows(result,goBack);
  const warehouseIds=new Map(state.data.warehouses.map(row=>[row.name,row.id]));
  const allGroups=state.data.subcategories.flatMap(sub=>{
    const category=state.data.categories.find(entry=>entry.id===sub.category_id && entry.warehouse_id===sub.warehouse_id);
    return category?[{id:sub.id,warehouseId:sub.warehouse_id,category:category.name,subcategory:sub.name}]:[];
  });
  const normalize=value=>String(value??"").normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
  const rows=result.rows.map(row=>{
    const warehouseId=warehouseIds.get(row.warehouseName);
    const scope=catalogScopeId(warehouseId);
    const groups=allGroups.filter(group=>group.warehouseId===scope);
    const scopeInventory=state.data.inventory.filter(item=>item.warehouse_id===warehouseId||item.warehouse_id===scope);
    const matching=scopeInventory.filter(item=>
      (row.sku ? normalize(item.sku)===normalize(row.sku) : normalize(item.name)===normalize(row.name)) &&
      (!row.category||item.category_name===row.category) && (!row.subcategory||item.subcategory_name===row.subcategory));
    let candidates=matching.length||!row.sku?matching:scopeInventory.filter(item=>
      normalize(item.name)===normalize(row.name) && (!row.category||item.category_name===row.category) &&
      (!row.subcategory||item.subcategory_name===row.subcategory));
    const alias=importCatalogAliases.get(normalize(row.name));
    const usesAlias=!candidates.length && alias && !row.sku;
    if (usesAlias) candidates=scopeInventory.filter(item=>
      normalize(item.name)===normalize(alias) && (!row.category||item.category_name===row.category) &&
      (!row.subcategory||item.subcategory_name===row.subcategory));
    const item=candidates.length===1 ? candidates[0] : null;
    const name=item?.name||row.name;
    const rule=importNameRules.find(([pattern])=>pattern.test(row.name)||pattern.test(name));
    const matchesGroup=group=>(!row.category||group.category===row.category)&&(!row.subcategory||group.subcategory===row.subcategory);
    const supplied=row.category&&row.subcategory?groups.find(matchesGroup):null;
    const proposed=(!candidates.length&&rule)?groups.filter(group=>matchesGroup(group)&&
      (group.subcategory===rule[1] || (rule[1]==="办公用品"&&group.category==="办公用品"&&group.subcategory==="办公文具"))):[];
    const group=supplied||(item&&groups.find(group=>group.id===item.subcategory_id))||(proposed.length===1?proposed[0]:null);
    const unit=row.unit||item?.unit||rule?.[2]||"";
    const conflictingUnit=Boolean(item?.unit&&row.unit&&item.unit!==row.unit);
    return {...row,name,unit,category:group?.category||row.category||"",subcategory:group?.subcategory||row.subcategory||"",
      groupId:group?.id??null,needsRecognition:!group||!unit||candidates.length>1||conflictingUnit||Boolean(usesAlias&&item),
      recognition:candidates.length>1?"同名物品，需确认分类":conflictingUnit?`档案单位为「${item.unit}」，请核对`:
        item?(row.name===name?"匹配已有档案":"已匹配原表名称 "+row.name):supplied?"使用表内分类":group?"按名称推荐":"请确认分类和单位"};
  });
  const draft={rows,errors:[...result.errors],groups:allGroups,warehouseIds,goBack};
  if (rows.some(row=>row.needsRecognition)) return importRecognitionModal(draft);
  return previewInventoryRows({rows:rows.map(row=>({...row})),errors:[...draft.errors]},goBack,()=>importRecognitionModal(draft));
}

function importRecognitionModal(draft) {
  const {rows,groups}=draft;
  const fields=rows.map((row,index)=>`<div class="import-recognition-row" data-recognition-row="${index}">
    <div><strong>${escapeHTML(row.name)}</strong><small>第 ${row.line} 行 · ${escapeHTML(row.warehouseName)} · ${escapeHTML(row.recognition)}</small></div>
    <select class="input" aria-label="${escapeHTML(row.name)}分类" data-recognition-class>
      <option value="">请选择大类 / 小类</option>${groups.filter(group=>group.warehouseId===catalogScopeId(draft.warehouseIds.get(row.warehouseName))).map(group=>`<option value="${group.id}" ${group.id===row.groupId?"selected":""}>${escapeHTML(group.category+" / "+group.subcategory)}</option>`).join("")}
    </select>
    <input class="input" aria-label="${escapeHTML(row.name)}计量单位" data-recognition-unit maxlength="12" placeholder="如 支" value="${escapeHTML(row.unit)}">
  </div>`).join("");
  workflowModal("核对分类和计量单位",`<p>核对识别结果。已有物品的单位应与档案一致。</p>
    <div class="import-recognition-list">${fields}</div>`,"apply-import-recognition","",true,"预览导入");
  modalRoot.importRecognitionDraft=draft;
  const back=modalRoot.querySelector('[data-action="close-modal"].button-secondary');
  back.dataset.action="back-to-import-recognition-source";
  back.textContent="返回导入";
}

async function previewInventoryRows(result,goBack=null,reviewRecognition=null) {
  const source=modalRoot.firstElementChild;
  const warehouses=new Map((state.data.warehouses||[]).map(row=>[row.id,row.name]));
  const officeName=warehouses.get(1)||OFFICE_WAREHOUSE_NAME;
  const warehouseIds=new Map([...warehouses].map(([id,name])=>[name,id]));
  const activeSubcategories = new Set(state.data.subcategories.map((row)=>row.id));
  const inventory = new Map(state.data.inventory.filter((item)=>activeSubcategories.has(item.subcategory_id)).map((item) => [JSON.stringify([warehouses.get(item.warehouse_id)||officeName,item.category_name,item.subcategory_name,item.name]),item]));
  const balances=new Map((state.data.inventoryWarehouseBalances||[]).map(row=>[`${row.warehouse_id}:${row.item_id}`,row.quantity]));
  const categories=new Map(state.data.categories.map(row=>[row.name,row.id]));
  const subcategories=new Set(state.data.subcategories.map(row=>JSON.stringify([row.warehouse_id,row.category_id,row.name])));
  const seen=new Set();
  for (const row of result.rows) {
    const key=JSON.stringify([row.warehouseName,row.category,row.subcategory,row.name]);
    const warehouseId=warehouseIds.get(row.warehouseName);
    const scope=catalogScopeId(warehouseId);
    const existing=inventory.get(key)||(scope!==warehouseId?
      inventory.get(JSON.stringify([warehouses.get(scope),row.category,row.subcategory,row.name])):null);
    const registered=warehouses.get(existing?.storage_warehouse_id);
    if (seen.has(key)) result.errors.push(`第 ${row.line} 行「${row.name}」在本批重复`);
    seen.add(key);
    row.expectedItemId=existing?.id??null;
    row.needsRestoration=existing?.item_active===0;
    row.safetyStock??=0;
    row.previewSku=existing?.sku?.trim()||(existing?"未登记":row.sku||"自动生成");
    if (!existing && !row.unit) row.unit=row.newUnit;
    row.previewUnit=existing?.unit||row.unit;
    const categoryId=state.data.categories.find((item)=>item.name===row.category && (item.warehouse_id??1)===scope)?.id??categories.get(row.category);
    if (!subcategories.has(JSON.stringify([scope,categoryId,row.subcategory])))
      result.errors.push(`第 ${row.line} 行的分类「${row.category} / ${row.subcategory}」不存在。请对照模板表2，或先创建分类。`);
    row.previewRegisteredWarehouse=registered!==row.warehouseName?registered:null;
    if (!warehouseId) result.errors.push(`第 ${row.line} 行的仓库不存在或已停用`);
    row.expectedWarehouseStock=existing ? balances.get(`${warehouseId}:${existing.id}`)??0 : null;
    if (row.stock===null) result.errors.push(`第 ${row.line} 行库存数量须填写非负整数，可在线修改。`);
  }
  if (!result.errors.length&&result.rows.length) {
    try {
      const validation=await api("/api/inventory/import",{method:"POST",body:JSON.stringify({rows:result.rows,quantityMode:"warehouse",validateOnly:true})});
      for (const issue of validation.issues||[]) {
        const row=result.rows[issue.index];
        result.errors.push(row?`第 ${row.line} 行「${row.name}」${issue.message}`:issue.message);
      }
    } catch (error) { result.errors.push(error.message); }
  }
  if (modalRoot.firstElementChild===source) importPreviewModal(result.rows,result.errors,goBack,reviewRecognition);
}

function countableInventory(catalog,warehouseId) {
  const recorded=new Set(catalog.inventoryWarehouseBalances.filter(row=>row.warehouse_id===warehouseId&&
    (row.quantity!==0||(warehouseId!==1&&row.stock_recorded))).map(row=>row.item_id));
  return new Map(catalog.inventory.filter(item=>Number(item.active??1)===1&&
    (item.warehouse_id===warehouseId||item.storage_warehouse_id===warehouseId||recorded.has(item.id))).map(item=>[item.id,item]));
}

async function startOnlineWarehouseCount(warehouseId) {
  const catalog=await api("/api/bootstrap");
  const warehouse=catalog.warehouses.find(row=>row.id===warehouseId);
  if (!warehouse) return toast("请选择有效的盘点仓库");
  const items=countableInventory(catalog,warehouseId);
  const balances=catalog.inventoryWarehouseBalances.filter(row=>row.warehouse_id===warehouseId&&items.has(row.item_id));
  if (!balances.length) return toast("这个仓库暂无可盘点物品");
  state.data=catalog;
  state.importCountWarehouse=warehouseId;
  renderOnlineWarehouseCount({warehouse,items,balances,values:new Map(),query:""});
}

function renderOnlineWarehouseCount(draft) {
  const {warehouse,items,balances,values,query}=draft;
  workflowModal("在线分仓盘点",`<p>${escapeHTML([warehouse.name,warehouse.address].filter(Boolean).join(" · "))}</p>
    <div class="filters"><label class="search"><input id="online-count-search" type="search" aria-label="搜索盘点物品" placeholder="物品或 SKU" value="${escapeHTML(query)}"></label>
      <span class="muted" id="online-count-summary" role="status"></span></div>
    <p class="muted">留空跳过，输入 0 登记为零。筛选时已填写的数量会保留。</p>
    <div class="table-wrap online-count-table"><table><thead><tr><th>物品</th><th>账面</th><th>实盘</th></tr></thead><tbody>
    ${balances.map(row=>{const item=items.get(row.item_id);return `<tr data-online-count-row="${row.item_id}"
      data-search="${escapeHTML(itemSearchFields(item))}">
      <td><strong>${escapeHTML(item.name)}</strong>${item.sku?`<small class="muted">${escapeHTML(item.sku)}</small>`:""}</td>
      <td>${row.stock_recorded===0?"待盘点":row.quantity+" "+escapeHTML(item.unit)}</td>
      <td><input class="input" data-online-count-quantity type="text" inputmode="numeric" autocomplete="off" value="${escapeHTML(values.get(row.item_id)||"")}"
        aria-label="实盘数量 ${escapeHTML(item.name)}"></td></tr>`;}).join("")}
    </tbody></table></div><p class="muted" id="online-count-empty" hidden>没有匹配的物品</p>`,
    "preview-online-count","",false,"预览盘点");
  modalRoot.onlineCountDraft=draft;
  filterOnlineWarehouseCount();
}

function filterOnlineWarehouseCount() {
  const draft=modalRoot.onlineCountDraft;
  draft.query=modalRoot.querySelector("#online-count-search").value;
  const terms=searchTerms(draft.query);
  const rows=[...modalRoot.querySelectorAll("[data-online-count-row]")];
  for (const row of rows) row.hidden=!matchesSearch(terms,row.dataset.search);
  const visible=rows.filter(row=>!row.hidden).length;
  modalRoot.querySelector("#online-count-summary").textContent=`显示 ${visible} 项 · 已填 ${draft.values.size} 项`;
  modalRoot.querySelector("#online-count-empty").hidden=visible>0;
}

function saveOnlineWarehouseCountInput(input) {
  const id=Number(input.closest("[data-online-count-row]").dataset.onlineCountRow);
  const value=input.value.trim();
  const draft=modalRoot.onlineCountDraft;
  if (value) draft.values.set(id,value);
  else draft.values.delete(id);
  const visible=modalRoot.querySelectorAll("[data-online-count-row]:not([hidden])").length;
  modalRoot.querySelector("#online-count-summary").textContent=`显示 ${visible} 项 · 已填 ${draft.values.size} 项`;
}

async function previewOnlineWarehouseCount() {
  const draft=modalRoot.onlineCountDraft;
  const errors=[];
  const rows=[];
  for (const balance of draft.balances) {
    const raw=draft.values.get(balance.item_id);
    if (!raw) continue;
    const quantity=readEmployeeClaimQuantity({value:raw});
    if (quantity===null) errors.push(`「${draft.items.get(balance.item_id).name}」请填写非负整数`);
    else rows.push({itemId:balance.item_id,expected:balance.quantity,recorded:Boolean(balance.stock_recorded??1),quantity,
      label:draft.items.get(balance.item_id).name});
  }
  if (!rows.length&&!errors.length) return toast("请填写至少一项实盘数量");
  if (rows.length>200) errors.push("每次最多提交 200 项盘点");
  state.data=await api("/api/bootstrap");
  warehouseCountPreview({warehouseId:draft.warehouse.id,rows,errors},()=>renderOnlineWarehouseCount(draft));
}

function warehouseCountPreview({warehouseId,rows,errors},goBack=null,reason="在线分仓盘点") {
  const warehouse=(state.data.warehouses||[]).find(row=>row.id===warehouseId);
  if (!warehouse) errors.push("盘点仓库不存在或已停用");
  const inventory=countableInventory(state.data,warehouseId);
  const balances=new Map((state.data.inventoryWarehouseBalances||[]).filter(row=>row.warehouse_id===warehouseId).map(row=>[row.item_id,row]));
  for (const row of rows) {
    const item=inventory.get(row.itemId);
    const balance=balances.get(row.itemId);
    const subject=row.line?`第 ${row.line} 行`:`「${row.label}」`;
    if (!item) errors.push(subject+"物品已停用或不存在");
    else if (row.line && (row.name!==item.name.trim()||row.sku!==(item.sku||"").trim()||row.unit!==(item.unit||"").trim()))
      errors.push(subject+"名称、SKU 或单位与物品编号不符，请重新下载盘点表并只填写实盘数量");
    else if ((balance?.quantity??0)!==row.expected || Boolean(balance?.stock_recorded??(warehouseId===1))!==row.recorded)
      errors.push(`${subject}库存已变，请按最新账面重新核对`);
    else if ((balance?.held??0)>row.quantity)
      errors.push(`${subject}实盘量小于已预占数量`);
  }
  const report=rows.map(row=>{
    const item=inventory.get(row.itemId);
    const delta=row.quantity-row.expected;
    return `<tr><td>${escapeHTML(item?.name||row.itemId)}</td><td>${row.recorded?row.expected:"待盘点"}</td>
      <td>${row.quantity} ${escapeHTML(item?.unit)}</td><td>${delta>0?"+":""}${delta}</td></tr>`;
  }).join("");
  workflowModal("分仓盘点预览",`<p>${escapeHTML(warehouse?.name||"")} · 已填 ${rows.length} 项</p>
    <div class="import-errors" role="alert" id="warehouse-count-errors" ${errors.length?"":"hidden"}>${errors.map(message=>`<p>${escapeHTML(message)}</p>`).join("")}</div>
    ${rows.length?`<div class="table-wrap"><table><thead><tr><th>物品</th><th>原账面</th><th>实盘</th><th>差额</th></tr></thead><tbody>${report}</tbody></table></div>`:""}
    <label class="field">盘点原因<input class="input" id="warehouse-count-import-reason" value="${escapeHTML(reason)}" maxlength="500"></label>`,
    "confirm-warehouse-count-import","",false,"确认盘点");
  modalRoot.warehouseCountImport={warehouseId,rows};
  modalRoot.inventoryImportBack=goBack;
  if (goBack) {
    const button=modalRoot.querySelector('.modal-footer [data-action="close-modal"]');
    button.dataset.action="back-to-inventory-import";
    button.textContent="返回修改";
  }
  if (!rows.length||errors.length) modalRoot.querySelector('[data-action="confirm-warehouse-count-import"]').disabled=true;
}

async function refresh(message) {
  await loadData();
  if (message) toast(message);
}

async function handleAction(action, target) {
  if (action==="employee-toolkit-proxy" && state.data.user.permissions?.includes("toolkit_proxy")) {
    state.toolkitProxyPage=true;
    state.toolkitProxyError=null;
    render();
    try { await loadToolkitProxy(); } catch(error) { state.toolkitProxyError=error.message; render(); }
    return;
  }
  if (action==="reverse-intake") {
    return workflowModal(`冲销 ${target.dataset.document}`,`<p>整张入库单的数量将从原仓扣回，并保留原记录。库存不足时整单无法冲销。</p>
      <label class="field">冲销原因<input id="intake-reversal-reason" class="input" maxlength="500" required></label>`,
      "confirm-reverse-intake",target.dataset.id,false,"确认冲销");
  }
  if (action==="confirm-reverse-intake") {
    const reason=modalRoot.querySelector("#intake-reversal-reason").value.trim();
    if (!reason) return toast("请填写冲销原因");
    await api("/api/replenishments/reverse",{method:"POST",body:JSON.stringify({id:Number(target.dataset.id),reason})});
    closeModal();
    await refresh();
    await loadIntakeHistory(state.intakeHistory?.page||1);
    return toast("已冲销整张入库单");
  }
  if (action==="manual-intake" || action==="new-supplement") {
    if (state.data.referenceOnly) return toast("当前为只读预览");
    const intake=action==="manual-intake";
    const selected=Number(modalRoot.querySelector("#import-default-warehouse, #import-count-warehouse")?.value);
    return stockDocumentModal(intake?"intake":"supplement",
      intake?(selected||Number(target.dataset.warehouse)||replenishmentWarehouseId()):(state.supplementWarehouse||1));
  }
  if (action==="toggle-receipt-prices") return receiptPricing(target.getAttribute("aria-pressed")!=="true");
  if (action==="stock-document-add") {
    if (target.closest(".intake-form")) return appendIntakeItem(0);
    const list=modalRoot.querySelector("#stock-document-lines");
    if (list.children.length>=50) return toast("每次最多 50 项明细");
    list.insertAdjacentHTML("beforeend",supplementLine());
    return list.lastElementChild.querySelector("[data-picker-trigger]").focus();
  }
  if (action==="supplement-quantity") {
    const input=target.closest("[data-stock-line]").querySelector("[data-stock-quantity]");
    if (Number(target.dataset.id)>0) input.stepUp(); else input.stepDown();
    return updateStockDocumentTotal();
  }
  if (action==="stock-document-remove") {
    const row=target.closest("[data-stock-line]");
    if (target.closest(".intake-form") || row.parentElement.children.length>1) row.remove();
    return updateStockDocumentTotal();
  }
  if (action==="receipt-template") {
    const Excel=await loadExcelLibrary();
    const book=new Excel.Workbook();
    inventorySheet(book,"入库明细",["物品名称","入库数量","单价（选填）","备注（选填）"],[34,18,18,34]);
    inventorySheet(book,"表2-填写说明",["字段","填写说明"],[24,65]).addRows([
      ["物品名称","填现有物品全名（含规格）或 SKU。重名物品在预览中核对。"],
      ["入库数量","填写本次数量，必须是正整数。库存盘点请使用「更新库存」。"],
      ["单价","选填，最多两位小数。"],["备注","选填。入库仓库和入库日期在网页选择。"]
    ]);
    return writeInventoryWorkbook(book,"批量入库模板");
  }
  if (action==="receipt-load-lines") return loadReceiptLines();
  if (action==="stock-document-submit") {
    const field=id=>modalRoot.querySelector("#"+id)?.value.trim()||"";
    const intake=modalRoot.querySelector(".stock-document").dataset.kind==="intake";
    const note=field("stock-document-note");
    const warehouseId=Number(field("stock-document-warehouse"));
    const timestamp=field("stock-document-date");
    const lines=[...modalRoot.querySelectorAll("[data-stock-line]")].map(row=>{
      const price=row.querySelector("[data-stock-price]");
      const quantity=row.querySelector("[data-stock-quantity]");
      if (!quantity.value || !quantity.checkValidity() || (price?.value && !price.checkValidity())) throw Error("请检查数量及单价格式");
      const newItem=row.querySelector("[data-receipt-create]")?.checked?{
        name:row.querySelector("[data-new-receipt-name]").value.trim(),unit:row.querySelector("[data-new-receipt-unit]").value.trim(),
        subcategoryId:Number(row.querySelector("[data-new-receipt-class]").value)
      }:null;
      if (newItem && (!newItem.name||!newItem.unit||!newItem.subcategoryId)) throw Error("请补齐新物品的名称、分类和单位");
      return {itemId:newItem?null:Number(row.querySelector('input[type="hidden"]').value),quantity:Number(quantity.value),
        ...(newItem?{newItem}:{}),
        ...(intake?{price:price?.value?Math.round(Number(price.value)*100):null,note:row.querySelector("[data-stock-note]")?.textContent||""}:{})};
    });
    if (!lines.length) return toast("请先添加物品");
    if (lines.some(row=>!row.itemId&&!row.newItem) || new Set(lines.map(row=>row.newItem?row.newItem.subcategoryId+":"+normalizeSearch(row.newItem.name):row.itemId)).size!==lines.length)
      return toast("请核对所有物品，同一物品只填写一行");
    if (!warehouseId || !timestamp) return toast("请填写仓库与时间");
    const body={warehouseId,lines,note};
    if (intake) {
      Object.assign(body,{businessDate:timestamp,kind:field("intake-kind"),supplier:field("intake-supplier")});
      const file=modalRoot.querySelector("#receipt-attachment").files[0];
      if (file) {
        if (file.size>600*1024) return toast("附件不能超过 600 KB");
        const bytes=new Uint8Array(await file.arrayBuffer());
        let binary="";
        for (const byte of bytes) binary+=String.fromCharCode(byte);
        body.attachment={name:file.name,data:btoa(binary)};
      }
    } else {
      const person=field("supplement-person");
      const reason=field("supplement-reason");
      if (!person || !reason) return toast("请选择领用人并填写补录原因");
      const panel=modalRoot.querySelector("#supplement-mode-panel");
      if (!panel.hidden && !field("supplement-mode")) return toast("请先核对盘点，再选择是否扣减库存");
      Object.assign(body,{person,businessAt:timestamp,reason,mode:field("supplement-mode")||null});
    }
    const signature=JSON.stringify(body);
    if (modalRoot.stockDocumentAttempt?.signature!==signature) modalRoot.stockDocumentAttempt={signature,key:crypto.randomUUID()};
    body.key=modalRoot.stockDocumentAttempt.key;
    const save=()=>api(intake?"/api/replenishments/manual":"/api/claims/supplement",{method:"POST",body:JSON.stringify(body)});
    let result;
    try { result=await save(); }
    catch(error) {
      if (error.code==="DUPLICATE_RECEIPT" || error.code==="POSSIBLE_DUPLICATE") {
        if (!window.confirm(error.message+"。确认这是独立业务并继续？")) return;
        body.acceptDuplicate=true;
        try { result=await save(); } catch(next) { error=next; }
      }
      if (!result && error.code==="COUNT_AFTER_CLAIM") {
        const panel=modalRoot.querySelector("#supplement-mode-panel");
        const items=new Map(state.data.inventory.map(item=>[item.id,item.name]));
        const detail=document.createElement("p");
        detail.className="muted";
        detail.textContent=(error.itemIds||[]).map(id=>items.get(id)).filter(Boolean).join("、");
        panel.querySelector("[data-affected-items]")?.remove();
        detail.dataset.affectedItems="";
        if (detail.textContent) panel.prepend(detail);
        panel.hidden=false;
        panel.querySelector("select").focus();
        return toast(error.message);
      }
      if (!result && error.code==="PENDING_DUPLICATE") {
        const panel=modalRoot.querySelector("#supplement-pending");
        const links=(error.requestIds||[]).filter(Number.isSafeInteger).map(id=>{
          if (!adminPermission("review")) return `#${id}`;
          const url=new URLSearchParams({view:"approvals",approval:id});
          if (state.regional?.region) url.set("region",state.regional.region);
          return `<a class="button button-secondary button-small" href="/?${escapeHTML(url.toString())}" target="_blank" rel="noopener">查看申请 #${id}</a>`;
        });
        panel.hidden=false;
        panel.innerHTML=`<strong>${escapeHTML(error.message)}</strong><div class="inline-actions">${links.join(" ")}</div>`;
        return;
      }
      if (!result) throw error;
    }
    closeModal();
    if (intake) {
      state.view="replenishment";
      state.receiptsView=true;
      state.receiptFilters={document:"RK-"+result.id};
      await refresh();
      await loadIntakeHistory();
      return toast(`入库单 RK-${result.id} · ${result.count} 项已入库`);
    }
    state.supplementWarehouse=warehouseId;
    if (adminPermission("claims")) {
      state.claimFilters={from:timestamp.slice(0,10),to:timestamp.slice(0,10)};
      state.claimPage=1;
      await loadClaims();
    }
    return toast(`领用补录 #${result.id} 已登记`);
  }
  if (action==="reverse-supplement" || action==="accounting-close" || action==="edit-receipt-price") {
    const price=action==="edit-receipt-price";
    const title=price?"修改入库单价":action==="reverse-supplement"?"撤销整单补录":target.dataset.id==="close"?"确认结账":"确认反结账";
    return workflowModal(title,`${price?'<label class="field">单价<input class="input" id="receipt-new-price" type="number" min="0" max="10000000" step=".01"></label>':""}
      <label class="field">原因<input class="input" id="accounting-reason" maxlength="500"></label>`,action+"-save",target.dataset.id);
  }
  if (["reverse-supplement-save","accounting-close-save","edit-receipt-price-save"].includes(action)) {
    const reason=modalRoot.querySelector("#accounting-reason").value.trim();
    if (!reason) return toast("请填写原因");
    const post=(path,body)=>api(path,{method:"POST",body:JSON.stringify(body)});
    if (action==="reverse-supplement-save") {
      await post("/api/claims/supplement",{action:"reverse",key:target.dataset.id,reason});
      closeModal();
      await loadClaims();
      return toast("补录已撤销");
    }
    if (action==="edit-receipt-price-save") {
      const input=modalRoot.querySelector("#receipt-new-price");
      if (!input.value||!input.checkValidity()) return toast("请输入有效单价");
      await post("/api/replenishments/receipt-detail?id="+target.dataset.id,{price:Math.round(Number(input.value)*100),reason});
      closeModal();
      return loadIntakeHistory(state.intakeHistory.page);
    }
    state.accounting=await post("/api/inventory/accounting?month="+state.accounting.month,{action:target.dataset.id,reason});
    closeModal();
    return render();
  }
  if (action==="download-receipt-attachment") {
    const {name,data}=await api("/api/replenishments/receipt-detail?id="+target.dataset.id);
    return downloadFile(name,new Blob([Uint8Array.from(atob(data),value=>value.charCodeAt(0))],{type:"application/octet-stream"}));
  }
  if (action==="open-accounting" || action==="accounting-back") {
    state.view=action==="open-accounting"?"accounting":"replenishment";
    state.receiptsView=true;
    render();
    return loadAdministrativeView();
  }
  if (action==="export-accounting") return exportStockAccounting();
  if (action==="open-receipt-document" || action==="clear-receipt-document") {
    state.view="replenishment";
    state.receiptsView=true;
    state.receiptFilters=action==="open-receipt-document"?{document:target.dataset.id}:{};
    closeModal();
    render();
    return loadIntakeHistory();
  }
  if (action==="stock-import-history") {
    const page=Number(target.dataset.page)||1;
    const {rows,total}=await api("/api/inventory/import-history?page="+page);
    return openModal(`<div class="modal-header"><h2>库存导入历史</h2></div>
      ${rows.length?rows.map(row=>`<details class="stock-import-details"><summary>${formatTime(row.posted_at)} · ${escapeHTML(row.actor)} · ${row.lines.length} 项${row.reversed_at?" · 已撤销":""}</summary>
        <ul>${row.lines.map(line=>`<li>${escapeHTML(line.name)} · ${escapeHTML(state.data.warehouses.find(w=>w.id===line.warehouseId)?.name||line.warehouseId)} · ${line.before} → ${line.after}</li>`).join("")}</ul>
        ${row.reversed_at?`<p>${escapeHTML(row.reversal_reason)}</p>`:`<button class="button button-ghost action-danger" data-action="reverse-stock-import" data-id="${escapeHTML(row.id)}">撤销此批</button>`}</details>`).join(""):"<p>暂无新版库存导入记录。</p>"}
      <div class="modal-footer">${page>1?`<button class="button button-secondary" data-action="stock-import-history" data-page="${page-1}">上一页</button>`:""}
      ${total>page*25?`<button class="button button-secondary" data-action="stock-import-history" data-page="${page+1}">下一页</button>`:""}
      <button class="button button-secondary" data-action="open-inventory-import">返回导入</button></div>`,true);
  }
  if (action==="reverse-stock-import") {
    return workflowModal("撤销库存导入",'<p class="muted">后续有库存变动或预占时，整批会保留。</p><label class="field">撤销原因<input class="input" id="reverse-stock-reason" maxlength="500"></label>',"reverse-stock-import-save",target.dataset.id);
  }
  if (action==="reverse-stock-import-save") {
    const reason=modalRoot.querySelector("#reverse-stock-reason").value.trim();
    if (!reason) return toast("请填写撤销原因");
    await api("/api/inventory/import-history",{method:"POST",body:JSON.stringify({id:target.dataset.id,reason})});
    closeModal();
    return refresh("库存导入已撤销");
  }
  if (action==="receipt-view-open" || action==="receipt-view-close") {
    state.receiptsView=action==="receipt-view-open";
    render();
    return loadReplenishmentData();
  }
  if (action==="intake-history-page") return loadIntakeHistory(Number(target.dataset.page));
  if (action==="export-intake-history") {
    const rows=[];
    let page=1, pages;
    do {
      const result=await api("/api/replenishments/history?"+new URLSearchParams({...state.receiptFilters,page,export:1}));
      rows.push(...result.rows);
      pages=result.pages;
    } while (++page<=pages);
    return downloadCSV("入库记录-"+localDate()+".csv",["单号","类型","仓库","业务日期","登记时间","物品","大类","小类","数量","单位","入库前","入库后","单价","金额","供应商","经办人","备注","状态","冲销原因"],
      rows.map(row=>[row.document,row.kind,row.warehouse_id==null?"仓库待确认":row.warehouse_name,row.business_date,row.updated_at,row.item_name,row.category,row.subcategory,
        row.quantity,row.unit,row.before_stock,row.after_stock,money(row.unit_price_cents),money(row.unit_price_cents==null?null:row.quantity*row.unit_price_cents),
        row.supplier,row.completed_by_name,row.receipt_note||row.note,row.reversed_at?"已冲销":"已入库",row.reversal_reason||""]));
  }
  if (action==="toolkit-proxy-preview") {
    const recipients=[...app.querySelectorAll("[data-toolkit-recipient]:checked")];
    if (!recipients.length || recipients.length>20) return toast("每批请选择 1 至 20 人");
    const kit=state.toolkitProxy;
    if (kit.available<recipients.length) return toast("工具包可用库存不足");
    const userIds=recipients.map(row=>row.value).sort();
    const signature=JSON.stringify(userIds);
    if (state.toolkitProxyDraft?.signature!==signature) state.toolkitProxyDraft={userIds,signature,key:crypto.randomUUID()};
    return workflowModal(`确认代领 ${userIds.length} 份`,`<p>${escapeHTML(recipients.map(row=>row.closest("label").querySelector("strong").textContent).join("、"))}</p>
      <ul>${kit.items.map(item=>`<li>${escapeHTML(item.name)} · ${item.quantity*userIds.length} ${escapeHTML(item.unit)}</li>`).join("")}</ul>`,
      "toolkit-proxy-submit","",false,"提交代领");
  }
  if (action==="toolkit-proxy-submit") {
    const {userIds,key}=state.toolkitProxyDraft;
    const result=await api("/api/toolkit-proxy",{method:"POST",body:JSON.stringify({userIds,key})});
    state.toolkitProxyDraft=null;
    closeModal();
    await loadToolkitProxy();
    return toast(`申请 #${result.id} 已提交 · ${result.count} 人待确认`);
  }
  if (action==="export-import-issues") {
    const issues=modalRoot.importErrors||[];
    return downloadCSV(`领物台-导入错误-${localDate()}.csv`,["文件行号","问题"],issues.map(message=>{
      const match=message.match(/^第 (\d+) 行(.*)$/);
      return match?[Number(match[1]),match[2].trim()]:["",message];
    }));
  }
  if (action==="export-operations") return exportOperations(target.dataset.exportKind);
  if (action==="refresh-onboarding") return loadOnboardingInvites();
  if (action==="toolkit-auto-push") {
    const autoPush=!state.regionalToolkit.autoPush;
    await api("/api/onboarding-kit",{method:"POST",body:JSON.stringify({autoPush})});
    state.onboardingStatus=null;
    await loadOnboardingInvites();
    return toast(autoPush?"已开启自动推送":"已关闭自动推送");
  }
  if (action==="toolkit-tab") {
    state.toolkitTab=target.dataset.tab;
    return render();
  }
  if (action==="toolkit-edit") return openToolkitEditor();
  if (action==="toolkit-copy") {
    const choices=state.regional.choices.filter(row=>row.id!==state.regional.region);
    return workflowModal("复制工具包配置",`<label class="field">来源地区<select class="input" id="toolkit-copy-region">
      ${choices.map(row=>`<option value="${escapeHTML(row.id)}">${escapeHTML(row.name)}</option>`).join("")}</select></label>
      <p class="muted">按 SKU 匹配本地物品，保留本地领取位置。请在保存前核对明细。</p>`,"toolkit-copy-load","","","查看明细");
  }
  if (action==="toolkit-copy-load") {
    const source=document.querySelector("#toolkit-copy-region").value;
    const remote=await api("/api/onboarding-kit?region="+encodeURIComponent(source));
    if (!remote.items.length) return toast("来源地区暂无工具包明细");
    const candidates=state.data.inventory.filter(item=>item.active && state.data.categories.some(row=>row.id===item.category_id && row.employee_visible));
    const itemQuantities={}, missing=[];
    for (const item of remote.items) {
      const matches=item.sku ? candidates.filter(row=>row.sku===item.sku) : [];
      if (matches.length===1) itemQuantities[matches[0].id]=item.quantity;
      else missing.push(item.name||"历史物品");
    }
    const current=state.regionalToolkit.qr;
    return openToolkitEditor({...current,target:"custom-items",itemIds:Object.keys(itemQuantities).map(Number),itemQuantities},missing);
  }
  if (action==="toolkit-assign") {
    const row=state.onboardingInvites.rows.find(person=>person.user_id===target.dataset.id);
    if (!row) return;
    return workflowModal("指定办公地区",`<label class="field">${escapeHTML(row.name)}<select class="input" id="toolkit-office-region">
      <option value="">按办公地址识别</option>${state.regional.choices.map(entry=>`<option value="${escapeHTML(entry.id)}"
        ${row.office.source==="manual"&&row.office.region===entry.id?"selected":""}>${escapeHTML(entry.name)}</option>`).join("")}</select></label>`,
      "toolkit-save-assignment",row.user_id);
  }
  if (action==="toolkit-save-assignment") {
    const assignment=document.querySelector("#toolkit-office-region").value||null;
    await api("/api/onboarding-kit",{method:"POST",body:JSON.stringify({userId:target.dataset.id,assignment})});
    closeModal();
    await loadOnboardingInvites();
    return toast("已更新办公地区");
  }
  if (action==="open-onboarding-batch") {
    const people=onboardingCandidates().filter(row=>state.onboardingSelection?.has(row.user_id));
    if (!people.length || people.length>20) return;
    state.onboardingBatch=people;
    openModal(`<div class="modal-header"><h2>推送给 ${people.length} 位新人</h2></div>
      <p>每人会收到一条带本人领取链接的钉钉私信。</p>
      <ul class="onboarding-batch-list">${people.map(row=>`<li>${escapeHTML(row.name)}</li>`).join("")}</ul>
      <div class="modal-footer"><button class="button button-secondary" data-action="close-modal">取消</button>
      <button class="button button-primary" data-action="send-onboarding-batch">确认推送</button></div>`);
    return;
  }
  if (action==="send-onboarding-batch") {
    const people=state.onboardingBatch||[];
    const result=await api("/api/onboarding-invites",{method:"POST",body:JSON.stringify({userIds:people.map(row=>row.user_id)})});
    const failed=result.results.filter(row=>!row.ok);
    state.onboardingSelection=new Set(failed.map(row=>row.userId));
    const names=new Map(people.map(row=>[row.user_id,row.name]));
    closeModal();
    await loadOnboardingInvites();
    openModal(`<div class="modal-header"><h2>批量推送结果</h2></div>
      <p>${result.simulation?"已模拟推送":"钉钉已受理"} ${result.results.length-failed.length} 人 · 未推送 ${failed.length} 人</p>
      ${failed.length?`<ul class="onboarding-batch-list">${failed.map(row=>`<li>${escapeHTML(names.get(row.userId))} · ${escapeHTML(row.message)}</li>`).join("")}</ul>`:""}
      <div class="modal-footer"><button class="button button-primary" data-action="close-modal">完成</button></div>`);
    return;
  }
  if (action==="push-onboarding") {
    try {
      const result=await api("/api/onboarding-invites",{method:"POST",body:JSON.stringify({userId:target.dataset.id})});
      toast(result.simulation?"已生成模拟私信":"钉钉已受理推送");
    } finally { await loadOnboardingInvites(); }
    return;
  }
  if (action==="reload-onboarding-claim") return loadOnboardingClaim();
  if (action==="redeem-onboarding") {
    try {
      await api("/api/onboarding-claim?code="+encodeURIComponent(state.onboardingCode),{method:"POST",body:JSON.stringify({revision:state.onboardingClaim?.revision})});
      await loadOnboardingClaim();
    } catch (error) {
      await loadOnboardingClaim();
      if (!state.onboardingClaim?.claimed) toast(error.message);
    }
    return;
  }
  if (action==="open-approval-queue") {
    closeModal();
    state.view="approvals";
    return loadDesktopApprovals();
  }
  if (action === "reload") return location.reload();
  if (action === "dingtalk-login") return dingTalkLogin();
  if (action === "toggle-menu") {
    const open=document.querySelector("#sidebar")?.classList.toggle("open");
    const trigger=document.querySelector(".mobile-menu");
    trigger?.setAttribute("aria-expanded",String(Boolean(open)));
    trigger?.setAttribute("aria-label",open?"关闭后台导航":"打开后台导航");
    if (!open) trigger?.focus();
    return;
  }
  if (action === "switch-role" && canSwitchPortal()) {
    state.toolkitProxyPage=false;
    const toEmployee = state.data.user.role === "admin";
    if (toEmployee) {
      if (state.previewRole) { state.previewRole = "employee"; state.data.user.role = "employee"; }
      else state.employeeView = true;
    } else {
      if (state.previewRole) { state.previewRole = "admin"; state.data.user.role = "admin"; }
      else state.employeeView = false;
      const url = new URL(location.href);
      if (url.searchParams.has("category")) {
        url.searchParams.delete("category");
        history.replaceState(null,"",url);
      }
    }
    closeModal();
    if (state.previewRole) render();
    else {
      try { await loadData(); }
      catch (error) { state.employeeView = !toEmployee; throw error; }
    }
    if (!toEmployee) await loadAdministrativeView();
    window.scrollTo(0,0);
    return;
  }
  if (action === "close-modal") return closeModal();
  if (action === "claim-category") {
    const rows=employeeCategoryGroups().get(target.dataset.label)||[];
    const category=target.dataset.category;
    if (requiresOnsiteScan()) return scanForClaim({category,codes:rows.map(row=>row.code)});
    if (!desktopEmployee()) return mobileCategorySelection(rows);
    if (rows.length<2) return desktopWarehouseModal(category);
    const options=rows.map(row=>`<option value="${escapeHTML(row.code)}" data-warehouse="${row.warehouse_id??1}">${escapeHTML(state.data.warehouses.find(w=>w.id===(row.warehouse_id??1))?.name||row.name)}</option>`).join("");
    return workflowModal(target.dataset.label,`<label class="field">领取位置<select id="employee-category-location" class="input">${options}</select></label>`,"desktop-group-selection",category,false,"选择物品");
  }
  if (action==="desktop-group-selection") {
    const selection=modalRoot.querySelector("#employee-category-location").selectedOptions[0];
    state.desktopRepeat=null;
    return openDesktopSelection(selection.value,Number(selection.dataset.warehouse));
  }
  if (action==="desktop-start-selection") {
    const warehouse=Number(modalRoot.querySelector("#desktop-warehouse").value);
    if (!warehouse) return toast("请先选择出库仓库");
    return openDesktopSelection(target.dataset.id,warehouse,state.desktopRepeat);
  }
  if (action==="desktop-history") return desktopRequestHistory();
  if (action === "scan-welcome-kit") return desktopEmployee()&&!state.regional?.scanOnly?openDesktopSelection("welcome-kit"):scanForClaim({category:"welcome-kit"});
  if (action === "claim-again") {
    const {rows}=await api("/api/claims?scope=mine&claim="+encodeURIComponent(target.dataset.id));
    if (!rows.length) return toast("该领用记录已更新，请刷新后重新选择");
    const first=rows[0];
    if (isWelcomeKitOrder(rows)) return toast("入职工具包已领取，每个账号限领一次");
    if (!requiresOnsiteScan()) {
      if (desktopEmployee()) return desktopWarehouseModal(first.category_code,rows);
      if (!first.pickup_qr_code && first.warehouse_id && rows.every(row=>row.category_code===first.category_code))
        return openDesktopSelection(first.category_code,first.warehouse_id,rows);
    }
    return scanForClaim({category:first.category_code,repeat:rows});

  }
  if (action === "employee-home") {
    if (state.toolkitProxyPage) {
      state.toolkitProxyPage=false;
      const url=new URL(location.href);
      if (url.searchParams.get("view")==="toolkit-proxy") {
        url.searchParams.delete("view");
        history.replaceState(null,"",url);
      }
      render();
    }
    window.scrollTo(0,0);
    return;
  }
  if (action === "scan") return scanForClaim();
  if (action === "submit-kit") {
    const warehouse=state.claimWarehouse;
    state.kitAttempt ||= {quantity:1,requestKey:crypto.randomUUID()};
    const result=await api("/api/claims/welcome-kit",{method:"POST",body:JSON.stringify({
      ...state.kitAttempt,warehouseId:warehouse.id??1,locationId:warehouse.locationId??null,qrCode:warehouse.qrCode
    })});
    state.kitAttempt=null;
    return showSubmittedClaim(result.id);
  }
  if (action === "employee-history") return desktopRequestHistory();
  if (action === "employee-claim-tab") return target.dataset.status==="completed"?employeeHistoryModal():desktopRequestHistory(1,target.dataset.status);
  if (action === "employee-history-page") return employeeHistoryModal(state.employeeHistoryQuery,Number(target.dataset.page));
  if (action==="member-directory-sync") return startDirectorySync();
  if (action==="member-hire-missing") { state.missingHireDate=!state.missingHireDate; state.memberPage=1; return loadMemberAccess(); }
  if (action==="member-page") { state.memberPage=Number(target.dataset.page);return loadMemberAccess(); }
  if (action==="member-edit") {
    const row=state.memberAccess?.find(entry=>entry.user_id===target.dataset.id);
    if (row) return memberAccessModal(row);
  }
  if (action==="member-save") {
    const permissions=[...modalRoot.querySelectorAll("[data-member-permission]:checked")].map(input=>input.dataset.memberPermission);
    const notifyReview=modalRoot.querySelector("#member-notify").checked;
    await api("/api/member-access",{method:"POST",body:JSON.stringify({userId:target.dataset.id,permissions,notifyReview})});
    closeModal(); await loadMemberAccess(); return toast("权限已保存");
  }
  if (action==="review-stock-holds") {
    state.view="approvals";
    const item=state.data.inventory.find(row=>row.id===Number(target.dataset.id));
    state.approvalFilters={status:"pending",warehouse:target.dataset.warehouse,q:item?.sku||item?.name||""};
    state.approvalPage=1;
    render();
    return loadDesktopApprovals();
  }
  if (action==="review-refresh") return loadDesktopApprovals();
  if (action==="review-reset") {
    state.approvalFilters={status:"pending"};
    state.approvalPage=1;
    return loadDesktopApprovals();
  }
  if (action==="legacy-claim-map") return legacyClaimMap();
  if (action==="legacy-claim-save" || action==="legacy-claim-unmap") {
    const ids=[...modalRoot.querySelectorAll("[data-legacy-id]:checked")].map(row=>Number(row.value));
    const userId=action==="legacy-claim-unmap"?null:modalRoot.querySelector("#legacy-owner")?.value;
    if (!ids.length || userId==="") return toast("请先勾选历史单据并选择成员");
    const form=modalRoot.querySelector("#legacy-claim-search");
    const {updated}=await api("/api/legacy-claim-owners",{method:"POST",body:JSON.stringify({ids,userId})});
    await legacyClaimMap(form.elements.q.value,form.elements.member.value);
    return toast(`已更新 ${updated} 条历史记录的归属`);
  }
  if (action==="review-page") { state.approvalPage=Number(target.dataset.page); return loadDesktopApprovals(); }
  if (action==="my-review-page") return desktopRequestHistory(Number(target.dataset.page),state.employeeRequestStatus);
  if (action==="withdraw-review") {
    if (!window.confirm("确认撤回该申请？库存预占将释放。")) return;
    await api(personalClaimPath("/api/desktop-claims/review"),{method:"POST",body:JSON.stringify({id:Number(target.dataset.id),action:"withdraw"})});
    await refresh();
    return desktopRequestHistory();
  }
  if (action==="review-batch") {
    const ids=[...app.querySelectorAll("[data-review-select]:checked")].map(input=>Number(input.value));
    if (!ids.length) return toast("请先勾选要确认的普通用品申请");
    if (!window.confirm(`确认处理 ${ids.length} 笔申请，并从各自仓库出库？`)) return;
    const {results}=await api("/api/desktop-claims/batch-review",{method:"POST",body:JSON.stringify({ids})});
    const failed=results.filter(row=>!row.ok);
    await refresh();
    await loadDesktopApprovals();
    openModal(`<div class="modal-header"><h2>批量确认结果</h2></div><p>已确认 ${results.length-failed.length} 笔</p>
      ${failed.length?`<ul>${failed.map(row=>`<li>#${row.id} · ${escapeHTML(row.message || "确认失败")}</li>`).join("")}</ul>`:""}
      <div class="modal-footer"><button class="button button-primary" data-action="close-modal">完成</button></div>`);
    return;
  }
  if (action==="review-notify") {
    await api("/api/desktop-claims/review",{method:"POST",body:JSON.stringify({id:Number(target.dataset.id),action:"notify"})});
    return loadDesktopApprovals();
  }
  if (action==="review-approve" || action==="review-reject") {
    const approving=action==="review-approve";
    return workflowModal(approving?"确认领用":"拒绝申领",approving?"<p>确认后按申请明细从所选仓库扣库。</p>":'<label class="field">拒绝原因<input class="input" id="desktop-review-note" maxlength="500"></label>',
      approving?"review-confirm-approve":"review-confirm-reject",target.dataset.id,false,approving?"确认领用":"确认拒绝");
  }
  if (action==="review-confirm-approve" || action==="review-confirm-reject") {
    const approving=action==="review-confirm-approve";
    const note=modalRoot.querySelector("#desktop-review-note")?.value.trim()||"";
    if (!approving&&!note) return toast("请填写拒绝原因");
    await api("/api/desktop-claims/review",{method:"POST",body:JSON.stringify({id:Number(target.dataset.id),action:approving?"approve":"reject",note})});
    closeModal();
    if (approving) await refresh();
    await loadDesktopApprovals();
    return toast(approving?"已确认出库":"申请已拒绝");
  }
  if (action === "refresh-qrs") { render(); return toast("二维码已刷新"); }
  if (action === "copy-qr") { await navigator.clipboard.writeText(qrTarget(target.dataset.category)); return toast("领用链接已复制"); }
  if (action === "download-qr") { const image=document.getElementById("qr-" + target.dataset.category); if(!image?.src) return; const link=document.createElement("a"); link.download=`领物台-${target.dataset.title}-二维码.gif`; link.href=image.src; link.click(); return toast("二维码已下载"); }
  if (action === "export-filtered-inventory") return exportInventory(filteredInventory(),selectedInventoryWarehouse());
  if (action === "export-inventory") return exportInventory();
  if (action === "export-claims") return exportClaims();
  if (action === "export-departments") return exportDepartments();
  if (action === "download-template") return downloadTemplate();
  if (action==="download-quick-template") return downloadQuickInventoryTemplate();
  if (action==="download-count-template") return downloadWarehouseCountTemplate();
  if (action === "new-item") return itemModal();
  if (action === "edit-item") return itemModal(state.data.inventory.find((item) => Number(item.id) === Number(target.dataset.id)));
  if (action==="choose-item-delete" || action==="delete-selected-items") {
    if (!canWriteItemDeletion()) return;
    const ids=action==="choose-item-delete"?[Number(target.dataset.id)]:
      state.locationScope.filter(item=>state.locationSelection.has(item.id)&&canDeleteInventoryItem(item)).map(item=>item.id);
    if (!ids.length) return toast("请先勾选在用物品");
    const {rows}=await itemDeletionRequest(ids,false);
    if (target.isConnected) showItemDeletion(rows);
  }
  if (action === "delete-item-confirm") {
    const previousBlocks=modalRoot.itemDeletionRows;
    const result=await itemDeletionRequest(target.dataset.ids.split(",").map(Number),true);
    const blocked=[...previousBlocks,...result.rows];
    for (const id of result.deleted) state.locationSelection?.delete(id);
    if (target.isConnected) {
      if (blocked.length) showItemDeletion(blocked,result.deleted.length);
      else closeModal();
    }
    if (result.deleted.length) return refresh(`已删除 ${result.deleted.length} 项物品`);
    return;
  }
  if (action==="view-delete-blocking-request" && adminPermission("review")) {
    state.approvalFilters={id:target.dataset.id,q:"#"+target.dataset.id,status:"pending"};
    state.approvalPage=1;
    state.view="approvals";
    closeModal();
    return loadDesktopApprovals();
  }
  if (action === "new-category") return categoryModal("category");
  if (action === "new-subcategory") {
    const parent=state.data.categories.find((row)=>row.id===Number(target.dataset.categoryId));
    if (parent) return categoryModal("subcategory",null,parent);
  }
  if (action === "view-catalog" || action === "edit-catalog") {
    const kind=target.dataset.kind;
    const id=Number(target.dataset.id);
    const sub=kind==="subcategory" ? state.data.subcategories.find((row)=>row.id===id) : null;
    const category=state.data.categories.find((row)=>row.id===(sub?.category_id??id));
    if (!category) return;
    if (action==="edit-catalog") return categoryModal(kind,sub||category,sub?category:null);
    state.inventoryCategory=category.code;
    state.inventorySubcategory=sub?.id||null;
    render();
    if (sub) focusInventoryResults();
    else document.querySelector(`[data-action="view-catalog"][data-kind="${kind}"][data-id="${id}"]`)?.focus({preventScroll:true});
    return;
  }
  if (action === "save-item") {
    const id=Number(target.dataset.id); const body={ name:document.querySelector("#item-name")?.value.trim(), sku:document.querySelector("#item-sku")?.value.trim(), unit:document.querySelector("#item-unit")?.value.trim(), stock:Number(document.querySelector("#item-stock")?.value||0), safetyStock:Number(document.querySelector("#item-safety")?.value||0), subcategoryId:Number(document.querySelector("#item-subcategory")?.value), warehouseId:Number(target.dataset.warehouseId)||selectedCatalogWarehouseId() }; if(!body.name) return toast("请输入物品名称");
    body.claimAccess=document.querySelector("#item-claim-access").value;
    body.claimUserIds=body.claimAccess==="restricted" ? document.querySelector("#item-claim-user-ids").value.split(/[，,\s]+/).filter(Boolean) : [];
    if (body.claimAccess==="restricted" && !body.claimUserIds.length) return toast("请填写至少一个钉钉 UserID");
    if(id) { body.expectedStock = Number(target.dataset.stock); body.reason = document.querySelector("#stock-adjustment-reason").value.trim(); if (body.stock === body.expectedStock) delete body.stock; else if (!body.reason) return toast("请填写盘点调整原因"); }
    if(id) await api(`/api/items/${id}`,{method:"PATCH",body:JSON.stringify(body)}); else await api("/api/catalog",{method:"POST",body:JSON.stringify({action:"createItem",...body})});
    closeModal(); return refresh("物品明细已保存");
  }
  if (action === "edit-claim") return editClaimModal((state.claimReport?.rows || state.data.claims).find((row) => Number(row.id) === Number(target.dataset.id)));
  if (action === "save-claim") { const quantity=Number(document.querySelector("#claim-edit-quantity").value); const reason=document.querySelector("#claim-edit-reason").value.trim(); if (!Number.isSafeInteger(quantity) || quantity < 1 || !reason) return toast("请填写正整数数量和修改原因"); await api(`/api/claims/${target.dataset.id}`,{method:"PATCH",body:JSON.stringify({quantity,reason,revision:Number(target.dataset.revision)})}); const row=state.data.claims.find((item)=>Number(item.id)===Number(target.dataset.id)); if(row) row.quantity=quantity; closeModal(); if (state.data.user.source === "preview") { const reportRow = state.claimReport?.rows.find((item) => Number(item.id) === Number(target.dataset.id)); if (reportRow) reportRow.quantity = quantity; render(); } else { await refresh(); await loadClaims(); } return toast("领用数量已修改"); }
  if (action === "claim-page" || action === "clear-claim-item" || action === "clear-claim-category") {
    state.claimPage = action === "claim-page" ? Number(target.dataset.page) : 1;
    if (action === "clear-claim-item") delete state.claimFilters.item;
    if (action === "clear-claim-category") delete state.claimFilters.category;
    return loadClaims();
  }
  if (action === "toggle-ranking") { state.fullRanking = !state.fullRanking; return render(); }
  if (action === "export-monthly") {
    const {rows}=await api("/api/claims?"+new URLSearchParams({...monthlyClaimFilters(),all:"1"}));
    return downloadClaimRows(rows);
  }
  if (action === "report-item") { state.reportItem = target.dataset.id; state.monthlyRows = null; render(); return loadMonthlyReport(); }
  if (action === "department-claims") {
    state.claimFilters = {...monthlyClaimFilters(),department:target.dataset.department || "",department_id:target.dataset.departmentId || "",legacy_department:target.dataset.department && !target.dataset.departmentId ? "1" : ""};
    state.claimPage = 1;
    state.claimReport = null;
    state.view = "claims";
    render();
    return loadClaims();
  }
  if (action === "location-assign") {
    const selected=state.locationScope.filter(item=>state.locationSelection.has(item.id));
    if (!selected.length) return;
    workflowModal("批量修改库存位置",`<p>将为已选的 <strong>${selected.length} 项物品</strong>设置库存位置。</p>
      <label class="field">目标库存位置<select class="input" id="location-assignment-warehouse">${warehouseOptions(null,"请选择仓库")}</select></label>
      <p class="muted">库存数量不变。实际搬运请在补货管理中办理调拨。</p>`,
      "location-assign-save","",true,"确认修改");
    modalRoot.locationAssignmentIds=selected.map(item=>item.id);
    modalRoot.querySelector('[data-action="location-assign-save"]').disabled=true;
    modalRoot.querySelector("#location-assignment-warehouse").focus();
    return;
  }
  if (action === "location-clear") {
    state.locationSelection.clear();
    syncLocationSelection();
    app.querySelector("#location-select-filtered").focus();
    return;
  }
  if (action === "location-assign-save") {
    const warehouse=modalRoot.querySelector("#location-assignment-warehouse");
    const warehouseId=Number(warehouse.value);
    if (!warehouseId) return toast("请选择仓库");
    warehouse.disabled=true;
    let result;
    try {
      result=await api("/api/warehouses/locations",{method:"POST",body:JSON.stringify({
        action:"register-warehouse",warehouseId,itemIds:modalRoot.locationAssignmentIds
      })});
    } finally { warehouse.disabled=false; }
    state.locationSelection.clear();
    closeModal();
    return refresh("已修改 "+result.assigned+" 项物品的库存位置");
  }
  if (action==="delete-claim" || action==="claim-bulk-delete") {
    const ids=action==="delete-claim" ? new Set([Number(target.dataset.id)]) : state.selectedClaims;
    const rows=state.claimReport?.rows.filter(row=>ids?.has(row.id))||[];
    if (rows.length) return claimDeleteModal(rows);
    return toast("请先选择要删除的记录");
  }
  if (action==="confirm-claim-delete") {
    const entries=state.claimDeleteEntries;
    const reason=modalRoot.querySelector("#claim-delete-reason").value.trim();
    if (!reason) return toast("请填写删除原因");
    const returnStock=modalRoot.querySelector("#claim-delete-stock").checked;
    const result=await api("/api/claims/delete",{method:"POST",body:JSON.stringify({entries,reason,returnStock})});
    const ids=new Set(entries.map(row=>row.id));
    state.data.claims=state.data.claims.filter(row=>!ids.has(row.id));
    closeModal();
    await loadClaims();
    if (!state.claimReport.rows.length && state.claimPage>1) {
      state.claimPage=Math.max(1,Math.ceil(state.claimReport.total/state.claimReport.size));
      await loadClaims();
    }
    await refresh();
    return toast("已删除 "+result.deleted+" 条领用记录");
  }
  if (action === "claim-address-edit") {
    if (!state.selectedClaims?.size) return;
    workflowModal("修改 "+state.selectedClaims.size+" 张单据的出库地址",'<label class="field">仓库名称（选填）<input class="input" id="claim-address-name" maxlength="80"></label><label class="field">实际出库地址<input class="input" id="claim-address-text" maxlength="240"></label><p>仅更正单据显示与导出的地址，库存不变。</p>',"claim-address-save","",true);
    return;
  }
  if (action === "claim-address-save") {
    const result=await api("/api/claims/warehouse-address",{method:"POST",body:JSON.stringify({ids:[...state.selectedClaims],warehouseName:document.querySelector("#claim-address-name").value,address:document.querySelector("#claim-address-text").value})});
    closeModal(); await loadClaims(); return toast("已修改 "+result.updated+" 张单据的地址");
  }
  if (action === "warehouse-edit") {
    const row=state.warehouseData?.warehouses.find((entry)=>entry.id===Number(target.dataset.id));
    workflowModal(row?"编辑仓库":"添加仓库",`<label class="field">名称<input class="input" id="wh-name" maxlength="80" value="${escapeHTML(row?.name || "")}"></label><label class="field">地址<input class="input" id="wh-address" maxlength="240" value="${escapeHTML(row?.address || "")}"></label>`,"warehouse-save",row?.id || "");
    return;
  }
  if (action === "warehouse-save") {
    await api("/api/warehouses",{method:"POST",body:JSON.stringify({id:Number(target.dataset.id)||null,name:document.querySelector("#wh-name").value,address:document.querySelector("#wh-address").value})});
    closeModal(); await refresh(); return loadWarehouseData();
  }
  if (action==="warehouse-delete") {
    const row=state.warehouseData?.warehouses.find(entry=>entry.id===Number(target.dataset.id));
    if (!row || row.id===1) return;
    return workflowModal("删除仓库",`<p>删除「${escapeHTML(row.name)}」？该仓库将从日常操作中移除，历史领用和调拨记录会保留。</p><p>删除前须调空库存，并改绑或删除使用该仓库的领用二维码。</p>`,"warehouse-delete-confirm",row.id,false,"确认删除");
  }
  if (action==="warehouse-delete-confirm") {
    const id=Number(target.dataset.id);
    await api("/api/warehouses",{method:"POST",body:JSON.stringify({action:"delete",id})});
    if (Number(state.locationWarehouse)===id) { state.locationWarehouse=1; state.locationSelection=new Set(); }
    closeModal(); await loadWarehouseData(); return refresh("仓库已删除");
  }
  if (action==="generate-transfer-list") {
    await refresh();
    state.officeTransferSelection=new Set();
    const count=officeTransferGroups().reduce((total,group)=>total+group.rows.length,0);
    render();
    return toast(count?`调拨清单已更新，共 ${count} 项`:"暂无符合条件的调拨物品");
  }
  if (action === "warehouse-transfer" || action==="open-office-transfer-batch") {
    const sourceId=Number(target.dataset.source);
    const itemId=Number(target.dataset.id);
    const group=officeTransferGroups().find(entry=>entry.warehouse.id===sourceId);
    const entries=group?.rows.filter(({item})=>itemId?item.id===itemId:state.officeTransferSelection?.has(`${sourceId}:${item.id}`))||[];
    if (entries.length>100) toast(`本批处理前 100 项，余下 ${entries.length-100} 项继续保留勾选`);
    const quantities=new Map(entries.slice(0,100).map(({item,quantity})=>[item.id,quantity]));
    if (itemId && !quantities.size) quantities.set(itemId,1);
    state.view="replenishment";
    state.replenishmentTarget=1;
    state.replenishmentItem=0;
    render();
    await loadWarehouseData();
    return warehouseTransferModal(sourceId,quantities);
  }
  if (action === "toggle-transfer-suggestions") { state.showTransferSuggestions=!state.showTransferSuggestions; return render(); }
  if (action === "warehouse-transfer-save") {
    const {lines,invalid}=takeTransferLines();
    const sourceId=Number(modalRoot.querySelector("#transfer-source").value);
    const destinationId=1;
    if (invalid || !lines.length || lines.length>100 || sourceId<=1)
      return toast("请检查调拨仓库与数量");
    const payload={sourceId,destinationId,lines};
    const signature=JSON.stringify(payload);
    if (state.transferAttempt?.signature!==signature) state.transferAttempt={signature,key:crypto.randomUUID()};
    const controls=[...modalRoot.querySelectorAll("#transfer-source,[data-transfer-qty]")];
    for (const control of controls) control.disabled=true;
    try {
      await api("/api/warehouses/transfer",{method:"POST",body:JSON.stringify({...payload,requestKey:state.transferAttempt.key})});
    } catch (error) {
      if (error.code==="WAREHOUSE_STOCK" && modalRoot.querySelector("#transfer-detail")) {
        await loadWarehouseData();
        state.transferSource=null;
        if (modalRoot.querySelector("#transfer-detail")) {
          modalRoot.querySelector("#transfer-source").innerHTML=transferSourceOptions(sourceId);
          state.transferDefaults={sourceId,quantities:new Map(lines.map(row=>[row.itemId,row.quantity]))};
          updateTransferWarehouses();
        }
      }
      throw error;
    } finally {
      for (const control of controls) control.disabled=false;
    }
    for (const row of lines) state.officeTransferSelection?.delete(`${sourceId}:${row.itemId}`);
    closeModal(); await refresh("已调拨 "+lines.length+" 种物品"); return loadWarehouseData();
  }
  if (action === "qr-edit") {
    if (state.regional && target.dataset.id==="welcome-kit") {
      state.view="onboarding";
      state.toolkitTab="config";
      return loadOnboardingInvites();
    }
    const row=qrEntries().find((entry)=>entry.code===target.dataset.id);
    workflowModal(row?"编辑领用二维码":"添加领用二维码",qrEditor(row),"qr-save",row?.code || "",true);
    return;
  }
  if (action === "qr-save" || action==="toolkit-save") {
    const toolkit=action==="toolkit-save";
    const name=document.querySelector("#claim-qr-name").value.trim();
    const options=[...modalRoot.querySelectorAll("[data-qr-item]")];
    const selected=options.filter((input)=>input.checked);
    if (!name) return toast("请输入扫码页名称");
    const previous=qrEntries().find((entry)=>entry.code===target.dataset.id);
    const quantityFor=(input)=>document.querySelector("#qr-item-qty-"+input.value);
    const sameItems=options.every((input)=>input.checked===input.defaultChecked) &&
      selected.every((input)=>quantityFor(input).value===quantityFor(input).defaultValue);
    const mode=!toolkit && previous && sameItems ? previous.target : "custom-items";
    const warehouseId=Number(document.querySelector("#claim-qr-warehouse").value)||null;
    const locationId=warehouseId===(previous?.warehouse_id??null) ? previous?.location_id??null : null;
    if (mode==="custom-items" && !selected.length) return toast("请至少勾选一种物品");
    if (toolkit && selected.length>50) return toast("工具包已选 "+selected.length+" 种，整份最多包含 50 种");
    const itemIds=selected.map((input)=>Number(input.value));
    const itemQuantities={};
    for (const id of itemIds) {
      const input=document.querySelector("#qr-item-qty-"+id);
      if (!input.value || !input.checkValidity()) {
        const search=modalRoot.querySelector("#claim-qr-item-search");
        search.value="";
        filterModalSearch(search);
        for (let group=input.closest("details");group;group=group.parentElement.closest("details")) group.open=true;
        input.focus();
        input.scrollIntoView({block:"center"});
        return toast(input.getAttribute("aria-label")+"须为 1–100 的整数");
      }
      itemQuantities[id]=Number(input.value);
    }
    const renameOnly=previous && sameItems && warehouseId===(previous.warehouse_id??null) && locationId===(previous.location_id??null);
    if (toolkit) {
      if (!warehouseId) return toast("请选择领取位置");
      const enabled=document.querySelector("#toolkit-enabled").checked;
      await api("/api/onboarding-kit",{method:"POST",body:JSON.stringify({name,itemIds,itemQuantities,warehouseId,enabled})});
    } else {
      await api("/api/claim-qrs",{method:"POST",body:JSON.stringify({code:target.dataset.id||null,name,target:mode,itemIds,itemQuantities,warehouseId,locationId,action:renameOnly?"rename":undefined})});
    }
    state.claimQrs=(await api("/api/claim-qrs")).rows;
    if (toolkit) {
      closeModal();
      await loadOnboardingInvites();
      return toast("工具包配置已保存");
    }
    closeModal(); render(); return toast("二维码已保存");
  }
  if (action === "qr-delete") {
    const row=qrEntries().find((entry)=>entry.code===target.dataset.id);
    if (!row) return;
    workflowModal("删除二维码",`<p>删除「${escapeHTML(row.name)}」后，已发出的二维码也会失效。</p>`,"qr-delete-confirm",row.code,true,"删除");
    return;
  }
  if (action === "qr-delete-confirm") {
    await api("/api/claim-qrs",{method:"POST",body:JSON.stringify({action:"delete",code:target.dataset.id})});
    state.claimQrs=(await api("/api/claim-qrs")).rows;
    state.qrRecycleOpen=true;
    closeModal(); render(); return toast("二维码已删除，可在已删除列表恢复");
  }
  if (action === "qr-restore") {
    await api("/api/claim-qrs",{method:"POST",body:JSON.stringify({action:"restore",code:target.dataset.id})});
    state.claimQrs=(await api("/api/claim-qrs")).rows;
    state.qrRecycleOpen=true;
    render(); return toast("二维码已恢复，原链接可继续使用");
  }
  if (action === "delete-catalog" || action === "cancel-catalog-delete") {
    const form=target.closest("#catalog-form");
    const confirming=action==="delete-catalog";
    if (form.dataset.saving || form.dataset.deleting) return;
    form.querySelector(".catalog-delete-confirm").hidden=!confirming;
    form.querySelector(".catalog-form-footer").hidden=confirming;
    showCatalogError(form,"");
    form.querySelector(confirming?"[data-action=cancel-catalog-delete]":"[data-action=delete-catalog]").focus();
    return;
  }
  if (action === "delete-catalog-confirm") {
    const form=target.closest("#catalog-form");
    const {kind,id,warehouseId}=form.dataset;
    form.dataset.deleting="1";
    showCatalogError(form,"");
    try { await api("/api/catalog",{method:"POST",body:JSON.stringify({action:kind==="category"?"deleteCategory":"deleteSubcategory",id:Number(id),warehouseId:Number(warehouseId)||selectedCatalogWarehouseId()})}); }
    catch (error) { return showCatalogError(form,error.message || "删除失败"); }
    finally { delete form.dataset.deleting; }
    if (kind==="category" && state.data.categories.some((row)=>row.id===Number(id) && row.code===state.inventoryCategory)) state.inventoryCategory="";
    if (kind==="subcategory" && state.inventorySubcategory===Number(id)) state.inventorySubcategory=null;
    closeModal(); return refresh("分类已删除");
  }
  if (action === "submit-employee-items") {
    const {lines,invalid}=employeeClaimSelection();
    if (invalid || lines.length>50) return toast("请检查领用数量");
    if (!lines.length) return toast("请先选择物品");
    const note=modalRoot.querySelector("#claim-note")?.value.trim();
    const warehouse=state.claimWarehouse;
    const signature=JSON.stringify([lines,note]);
    if (state.employeeClaimAttempt?.signature!==signature) state.employeeClaimAttempt={signature,key:crypto.randomUUID()};
    const desktop=target.dataset.mode==="desktop";
    const endpoint=desktop ? "/api/desktop-claims" :
      target.dataset.mode==="custom" ? "/api/claims/custom-qr" : "/api/claims/category";
    const result=await api(endpoint,{method:"POST",body:JSON.stringify({
      categoryCode:warehouse.category,warehouseId:warehouse.id??1,locationId:warehouse.locationId??null,
      qrCode:warehouse.qrCode,requestKey:state.employeeClaimAttempt.key,lines,note
    })});
    state.employeeClaimAttempt=null;
    return showSubmittedClaim(result.id);
  }
  if (action === "warehouse-tab") { state.warehouseTab=target.dataset.tab; state.warehousePage=1; state.locationSelection=new Set(); return render(); }
  if (action === "warehouse-page") { state.warehousePage=Number(target.dataset.page); return render(); }
  if (action==="record-loss" || action==="record-warehouse-count") {
    const item=state.data.inventory.find(row=>row.id===Number(target.dataset.id));
    if (item && !state.data.referenceOnly) return warehouseAdjustmentModal(item,action==="record-loss",Number(target.dataset.warehouse)||(state.view==="warehouse"?state.locationWarehouse:selectedCatalogWarehouseId()));
    return;
  }
  if (action==="save-warehouse-count") {
    const warehouseId=Number(modalRoot.querySelector("#adjustment-warehouse").value);
    const input=modalRoot.querySelector("#warehouse-count");
    const quantity=Number(input.value);
    const reason=modalRoot.querySelector("#warehouse-count-reason").value.trim();
    if (!input.value || !Number.isSafeInteger(quantity) || !input.checkValidity() || !reason) return toast("请填写有效的数量和原因");
    const field=target.dataset.loss==="1"?"lossQuantity":"warehouseCount";
    await api("/api/items/"+target.dataset.id,{method:"PATCH",body:JSON.stringify({
      warehouseId,expectedWarehouseStock:Number(target.dataset.stock),[field]:quantity,reason
    })});
    closeModal();
    if (state.view==="warehouse") await loadWarehouseData();
    return refresh("分仓库存已更新");
  }
  if (action === "item-replenishment") {
    state.replenishmentItem = Number(target.dataset.id);
    const row=state.data.replenishments.find(entry=>entry.item_id===state.replenishmentItem);
    state.replenishmentTarget=Number(target.dataset.warehouse)||row?.target_warehouse_id||1;
    state.view = "replenishment";
    closeModal();
    render();
    return loadReplenishmentData();
  }
  if (action==="warehouse-replenishment") {
    const itemId=Number(target.dataset.id);
    const item=state.data.inventory.find(row=>row.id===itemId);
    const supplies=(state.data.warehouses||[]).filter(row=>row.id!==1);
    if (!item || !supplies.length) return toast("请先在仓库档案中添加补货仓库");
    const matching=(state.data.warehouseShortages||[]).filter(row=>row.item_id===itemId);
    const candidates=matching.length ? supplies.filter(row=>matching.some(need=>need.warehouse_id===row.id)) : supplies;
    if (candidates.length===1) return generateReplenishment(itemId,candidates[0].id);
    return workflowModal("选择补货仓库",`<label class="field">仓库<select class="input" id="shortage-warehouse">
      <option value="">请选择补货仓库</option>${candidates.map(row=>`<option value="${row.id}">${escapeHTML(row.name)}</option>`).join("")}</select></label>`,
    "warehouse-replenishment-save",itemId,false,"生成补货单");
  }
  if (action==="warehouse-replenishment-save") {
    const warehouseId=Number(modalRoot.querySelector("#shortage-warehouse")?.value);
    if (warehouseId<=1) return toast("请选择补货仓库");
    return generateReplenishment(Number(target.dataset.id),warehouseId);
  }
  if (action === "stock-history") {
    const item = state.data.inventory.find((row) => row.id === Number(target.dataset.id));
    if (!item) return toast("物品已不存在，请刷新库存");
    const contextId=Number(target.dataset.warehouse);
    const contextBalance=inventoryBalances(item,inventoryBalancesByItem()).find(row=>row.warehouse_id===contextId);
    const pending = state.data.replenishments.filter((row) => row.item_id === item.id);
    const quantity = pending.reduce((total,row) => total + Number(row.quantity),0);
    const unit = escapeHTML(item.unit);
    const status = Number(item.active ?? 1) !== 1 ? "已停用" : item.stock < 0 ? "负库存" : Number(item.stock) === 0 ? "缺货" : item.stock < item.safety_stock ? "低库存" : "库存充足";
    const [claims, receipts, movements] = await Promise.all([
      adminPermission("claims") ? api("/api/claims?item=" + item.id) : {rows:[]},
      state.data.user.source === "preview" ? { rows: (state.receipts || []).filter((row) => row.item_id === item.id) } : api("/api/replenishments/history?item=" + item.id),
      api("/api/inventory/movements?item=" + item.id),
    ]);
    openModal(`<div class="panel-header"><div><h2>${escapeHTML(item.name)}</h2><p>${escapeHTML(item.category_name)} / ${escapeHTML(item.subcategory_name)}${item.sku ? " · " + escapeHTML(item.sku) : ""} · ${status}</p></div><button class="button button-secondary" data-action="close-modal">关闭</button></div>
      ${contextBalance?`<p class="muted">当前分仓 · ${escapeHTML(contextBalance.name)} · ${contextBalance.stock_recorded===0?"待盘点":contextBalance.quantity+" "+unit}</p>`:""}
      <dl class="item-stock-summary">
        <div><dt>总库存</dt><dd>${item.stock} ${unit}</dd></div>
        <div><dt>安全库存</dt><dd>${item.safety_stock ?? "未设"} ${unit}</dd></div>
        <div><dt>库存缺口</dt><dd>${item.safety_stock == null ? "—" : Math.max(0,item.safety_stock-item.stock)} ${unit}</dd></div>
        <div><dt>待补货量</dt><dd>${quantity} ${unit}</dd></div><div><dt>库存位置</dt><dd>${escapeHTML(inventoryWarehouseName(item) || "未登记")}</dd></div>
      </dl>
      <div class="filters">${pending.length ? `<button class="button button-primary" data-action="item-replenishment" data-id="${item.id}">查看 ${pending.length} 张补货单</button>` : Number(item.active ?? 1) === 1 && item.stock >= 0 && (Number(item.stock) === 0 || item.stock < item.safety_stock) ? `<button class="button button-primary" data-action="generate-replenishment" data-id="${item.id}">补这项</button>` : "<span>暂无待办补货单</span>"}<button class="button button-secondary" data-action="record-warehouse-count" data-warehouse="${Number(target.dataset.warehouse)||""}" data-id="${item.id}">分仓盘点</button><button class="button button-secondary" data-action="record-loss" data-warehouse="${Number(target.dataset.warehouse)||""}" data-id="${item.id}" ${(contextBalance?.available??item.stock) > 0 && !state.data.referenceOnly ? "" : "disabled"}>登记盘亏</button></div>
      <h3>库存流水（最近 100 条）</h3>${movementTable(movements.rows)}
      ${adminPermission("claims")?`<details><summary>最近领用（${claims.rows.length} 条）</summary>${claimsTable(claims.rows,true)}</details>`:""}
      <details><summary>最近入库（${receipts.rows.length} 条）</summary>${receiptTable(receipts.rows)}</details>`, true);
    return;
  }
  if (action === "generate-replenishment") {
    const targetWarehouse=Number(target.dataset.warehouse)||0;
    return generateReplenishment(Number(target.dataset.id)||null,targetWarehouse||replenishmentWarehouseId());
  }
  if (action === "qty-minus" || action === "qty-plus") {
    const row = state.data.replenishments.find((item) => item.id === Number(target.dataset.id));
    if (row) return saveReplenishmentQuantity(row, Math.max(1, Number(row.quantity) + (action === "qty-plus" ? 1 : -1)));
  }
  if (action === "complete-one") return completeRows(state.data.replenishments.filter((row) => row.id === Number(target.dataset.id)));
  if (action==="cancel-replenishment") {
    if (!window.confirm("确认取消此补货单？")) return;
    await api("/api/replenishments/"+target.dataset.id+"/cancel",{method:"POST",body:"{}"});
    await refresh("补货单已取消");
    return loadReceipts();
  }
  if (action === "complete-all") return completeRows(replenishmentRows().filter(row=>state.replenishmentSelection?.has(row.id)));
  if (action === "open-inventory-import") return inventoryImportModal();
  if (action==="resolve-import-warehouse") {
    const choice=modalRoot.querySelector("#import-resolve-warehouse");
    if (!choice.value) { choice.focus(); return toast("请选择本次的记账仓库"); }
    const {result,goBack}=modalRoot.importWarehouseDraft;
    for (const row of result.rows) if (!row.explicitWarehouse) row.warehouseName=choice.value;
    return prepareImportRecognition(result,goBack);
  }
  if (action==="review-import-recognition") return modalRoot.reviewImportRecognition?.();
  if (action==="edit-import-quantities" || action==="apply-import-quantities") {
    if (action==="edit-import-quantities") {
      const draft={rows:modalRoot.importRows,errors:modalRoot.importErrors,goBack:modalRoot.inventoryImportBack,review:modalRoot.reviewImportRecognition};
      const view=draft.rows.map((row,index)=>`<label class="field">${escapeHTML(row.name)} · ${escapeHTML(row.warehouseName)}
        <input class="input" type="number" min="0" step="1" required data-import-qty="${index}" value="${row.stock??""}"></label>`).join("");
      workflowModal("修改本批库存数量",`<div class="field-grid">${view}</div>`,"apply-import-quantities","",true,"重新预览");
      modalRoot.importQuantityDraft=draft;
      return;
    }
    const draft=modalRoot.importQuantityDraft;
    const inputs=[...modalRoot.querySelectorAll("[data-import-qty]")];
    if (inputs.some(input=>!input.checkValidity()||!Number.isSafeInteger(Number(input.value)))) return toast("请输入非负整数");
    const rows=draft.rows.map((row,index)=>({...row,stock:Number(inputs[index].value)}));
    const errors=draft.errors.filter(message=>!message.includes("可在线修改。")&&!message.includes("目标数量小于该仓已预占数量"));
    return previewInventoryRows({rows,errors},draft.goBack,draft.review);
  }
  if (action==="restore-import-items") {
    const rows=modalRoot.importRows.map(row=>row.needsRestoration?{...row,restoreInactive:true}:row);
    const errors=modalRoot.importErrors.filter(message=>!message.includes("物品已停用，请在预览中确认恢复"));
    return previewInventoryRows({rows,errors},modalRoot.inventoryImportBack,modalRoot.reviewImportRecognition);
  }
  if (action==="back-to-import-recognition-source") return modalRoot.importRecognitionDraft.goBack?.();
  if (action==="apply-import-recognition") {
    const draft=modalRoot.importRecognitionDraft;
    const rows=[];
    for (const [index,entry] of [...modalRoot.querySelectorAll("[data-recognition-row]")].entries()) {
      const choice=entry.querySelector("[data-recognition-class]");
      const unit=entry.querySelector("[data-recognition-unit]");
      const group=draft.groups.find(group=>group.id===Number(choice.value));
      if (!group || !unit.value.trim()) {
        (group?unit:choice).focus();
        return toast("请补齐该行的分类和计量单位");
      }
      const row=draft.rows[index];
      rows.push({...row,groupId:group.id,category:group.category,subcategory:group.subcategory,
        unit:unit.value.trim(),recognition:group.id!==row.groupId||unit.value.trim()!==row.unit?"人工确认":row.recognition});
    }
    const reviewed={...draft,rows};
    return previewInventoryRows({rows:rows.map(row=>({...row})),errors:[...draft.errors]},draft.goBack,()=>importRecognitionModal(reviewed));
  }
  if (action==="inventory-import-mode") {
    const warehouse=modalRoot.querySelector("#import-default-warehouse, #import-count-warehouse");
    return inventoryImportModal(target.dataset.mode,{warehouseId:Number(warehouse?.value)});
  }
  if (action==="preview-paste-inventory") return previewPastedInventory();
  if (action==="back-to-inventory-import") return modalRoot.inventoryImportBack?.();
  if (action==="start-online-count") {
    const warehouseId=Number(modalRoot.querySelector("#import-count-warehouse")?.value || target.dataset.warehouse);
    return startOnlineWarehouseCount(warehouseId);
  }
  if (action==="preview-online-count") return previewOnlineWarehouseCount();
  if (action === "choose-import") return document.querySelector("#inventory-file")?.click();
  if (action === "confirm-import") {
    const rows=modalRoot.importRows || [];
    try {
      const result=await api("/api/inventory/import",{method:"POST",body:JSON.stringify({rows,quantityMode:"warehouse"})});
      closeModal();
      return refresh(`已导入 ${result.imported} 条库存数据`);
    } catch (error) {
      if (!["STALE_IMPORT","ITEM_ARCHIVED","CATEGORY_ARCHIVED","INVALID_WAREHOUSE"].includes(error.code)) throw error;
      return importPreviewModal(rows,[error.message+"，请返回并重新上传或预览粘贴内容。"],modalRoot.inventoryImportBack,modalRoot.reviewImportRecognition);
    }
  }
  if (action==="confirm-warehouse-count-import") {
    const reason=modalRoot.querySelector("#warehouse-count-import-reason").value.trim();
    if (!reason) return toast("请填写盘点原因");
    try {
      const result=await api("/api/inventory/warehouse-count",{method:"POST",body:JSON.stringify({...modalRoot.warehouseCountImport,reason})});
      closeModal();
      return refresh(`已盘点 ${result.count} 项物品`);
    } catch (error) {
      if (error.code!=="STALE_WAREHOUSE_COUNT") throw error;
      const names=state.data.inventory.filter(item=>error.itemIds?.includes(item.id)).map(item=>item.name);
      const notice=modalRoot.querySelector("#warehouse-count-errors");
      notice.textContent=error.message+(names.length?" · "+names.join("、"):"");
      notice.hidden=false;
      target.dataset.blocked="true";
    }
  }
}

function demoReplenishments() {
  return state.data.inventory.filter((item) => Number(item.active ?? 1) === 1 && Number(item.stock) >= 0 && (Number(item.stock) === 0 || Number(item.stock) < Number(item.safety_stock))).map((item,index)=>({id:Date.now()+index,item_id:item.id,item_name:item.name,unit:item.unit,stock:item.stock,safety_stock:item.safety_stock,suggested_quantity:Math.max(1,item.safety_stock-item.stock),quantity:Math.max(1,item.safety_stock-item.stock),status:"draft",category_name:item.category_name,subcategory_name:item.subcategory_name}));
}

app.addEventListener("toggle",(event)=>{
  const entry=event.target;
  if (!entry.matches("[data-inventory-entry]") || !entry.isConnected) return;
  state.openInventoryItems ||= new Set();
  const id=Number(entry.dataset.inventoryEntry);
  if (entry.open) state.openInventoryItems.add(id);
  else state.openInventoryItems.delete(id);
},true);

app.addEventListener("click", async (event) => {
  const nav = event.target.closest("[data-nav]");
  if (nav) {
    if (state.view!==nav.dataset.nav) state.locationSelection?.clear();
    state.view = nav.dataset.nav;
    if (state.view === "inventory") { state.stockFilter = nav.dataset.stockFilter || ""; state.inventoryCategory = ""; state.inventorySubcategory=null; state.inventoryLocation = nav.dataset.inventoryLocation || ""; state.search = ""; }
    if (state.view === "claims") state.claimFilters ||= recentClaimFilters();
    if (state.view === "replenishment") {
      state.replenishmentItem=Number(nav.dataset.replenishmentItem||0);
      if (nav.dataset.replenishmentTarget) state.replenishmentTarget=Number(nav.dataset.replenishmentTarget);
      state.replenishmentSelection=new Set();
    }
    render();
    try {
      if (state.view === "warehouse") await loadWarehouseData();
      if (state.view === "qrcodes") { state.claimQrs=(await api("/api/claim-qrs")).rows; render(); }
      if (state.view === "claims" && adminPermission("claims")) await loadClaims();
      if (["approvals","settings","onboarding"].includes(state.view)) await loadAdministrativeView();
      if (state.view === "departments") await loadMonthlyReport();
      if (state.view === "accounting") await loadStockAccounting();
      if (state.view === "replenishment") await loadReplenishmentData();
    } catch (error) { toast(error.message); }
    return;
  }
  return dispatchAction(event);
});

async function dispatchAction(event) {
  const target = event.target.closest("[data-action]");
  if (!target || target.disabled || target.dataset.pending) return;
  if (target.matches(".modal-backdrop") && event.target.closest("[data-modal]")) return;
  const modalWasOpen=Boolean(modalRoot.firstElementChild);
  target.dataset.pending = "1";
  const isButton = target instanceof HTMLButtonElement;
  if (isButton) target.disabled = true;
  try { await handleAction(target.dataset.action,target); }
  catch (error) { toast(error.message || "操作失败"); }
  finally {
    delete target.dataset.pending;
    if (isButton) {
      target.disabled = target.dataset.blocked==="true";
      if (target.isConnected && target.dataset.action==="submit-employee-items") updateEmployeeClaimSummary();
      if (target.isConnected && target.dataset.action==="warehouse-transfer-save") updateTransferSummary();
      if (!modalWasOpen && modalRoot.firstElementChild && target.isConnected) modalRoot.returnFocus=target;
    }
  }
}

modalRoot.addEventListener("click",(event)=>{
  const transferStep=event.target.closest("[data-transfer-step]");
  if (transferStep) {
    if (modalRoot.querySelector("[data-pending]")) return;
    const row=transferStep.closest("[data-transfer-item]");
    const input=row.querySelector("[data-transfer-qty]");
    const limit=Number(row.dataset.limit);
    input.value=String(Math.max(0,Math.min(limit,Math.min(limit,readEmployeeClaimQuantity(input)??0)+Number(transferStep.dataset.transferStep))));
    updateTransferQuantity(input);
    if (transferStep.disabled) input.focus({preventScroll:true});
    return;
  }
  const step=event.target.closest("[data-claim-step]");
  if (step) return stepEmployeeClaim(step);
  return dispatchAction(event);
});
modalRoot.addEventListener("keydown",(event)=>{
  const modal=event.target.closest("[data-modal]");
  if (!modal) return;
  if (event.key==="Escape") {
    event.preventDefault();
    if (!modal.querySelector("[data-pending]")) closeModal();
  }
  if (event.key==="Tab") {
    const controls=[...modal.querySelectorAll("button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],summary")].filter((node)=>node.getClientRects().length);
    const first=controls[0];
    const last=controls.at(-1);
    if (event.shiftKey && (event.target===first || event.target===modal) && last) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && event.target===last) {
      event.preventDefault();
      first.focus();
    }
  }
});

function filterModalSearch(input) {
  if (input.id==="transfer-search") return filterTransferItems();
  if (input.id==="online-count-search") return filterOnlineWarehouseCount();
  const terms=searchTerms(input.value);
  if (input.id==="employee-item-search") {
    const rows=[...modalRoot.querySelectorAll("[data-claim-search-text]")];
    for (const row of rows) row.hidden=!matchesSearch(terms,row.dataset.claimSearchText);
    modalRoot.querySelector("#employee-item-search-empty").hidden=rows.some((row)=>!row.hidden);
  }
  if (input.id==="claim-qr-item-search") {
    const rows=[...modalRoot.querySelectorAll("[data-qr-item-label]")];
    for (const row of rows) row.hidden=!matchesSearch(terms,row.dataset.qrItemLabel);
    for (const group of modalRoot.querySelectorAll("[data-qr-group]")) {
      group.hidden=!group.querySelector("[data-qr-item-label]:not([hidden])");
      if (terms.length) {
        group.dataset.beforeSearch??=String(group.open);
        group.open=!group.hidden;
      } else if (group.dataset.beforeSearch!==undefined) {
        group.open=group.dataset.beforeSearch==="true";
        delete group.dataset.beforeSearch;
      }
    }
    modalRoot.querySelector("#claim-qr-empty").hidden=rows.some((row)=>!row.hidden);
    updateQrGroupSelection();
  }
}
modalRoot.addEventListener("input",(event)=>{
  if (event.isComposing) return;
  if (event.target.matches("[data-online-count-quantity]")) return saveOnlineWarehouseCountInput(event.target);
  if (event.target.matches("[data-transfer-qty]")) updateTransferQuantity(event.target);
  if (event.target.matches("[data-claim-quantity]")) updateEmployeeClaimQuantity(event.target);
  if (event.target.type==="search") filterModalSearch(event.target);
});
modalRoot.addEventListener("compositionend",(event)=>{
  if (event.target.matches("[data-online-count-quantity]")) return saveOnlineWarehouseCountInput(event.target);
  if (event.target.matches("[data-transfer-qty]")) updateTransferQuantity(event.target);
  if (event.target.matches("[data-claim-quantity]")) updateEmployeeClaimQuantity(event.target);
  if (event.target.type==="search") filterModalSearch(event.target);
});
modalRoot.addEventListener("focusin",(event)=>{
  if (event.target.matches("[data-claim-quantity],[data-transfer-qty]") && event.target.value==="0") event.target.select();
});
modalRoot.addEventListener("focusout",(event)=>{
  if (event.target.matches("[data-transfer-qty]")) updateTransferQuantity(event.target,true);
  if (event.target.matches("[data-claim-quantity]")) updateEmployeeClaimQuantity(event.target,true);
});
modalRoot.addEventListener("change",(event)=>{
  if (event.target.id==="import-default-warehouse") {
    const category=modalRoot.querySelector("#import-default-category");
    if (category) {
      category.replaceChildren(...importCategories(Number(event.target.value)).map(row=>new Option(row.name,row.id)));
      updateQuickImportSubcategories();
    }
    return;
  }
  if (event.target.id==="import-default-category") { updateQuickImportSubcategories(); return; }
  if (event.target.id==="import-auto-detect") { syncImportDetection(); return; }
  if (event.target.id==="location-assignment-warehouse") {
    modalRoot.querySelector('[data-action="location-assign-save"]').disabled=!event.target.value;
    return;
  }
  if (event.target.dataset.memberPermission==="review") {
    const notify=modalRoot.querySelector("#member-notify");
    notify.disabled=!event.target.checked;
    if (notify.disabled) notify.checked=false;
  }
  if (event.target.id==="item-claim-access") modalRoot.querySelector("#item-claim-recipients").hidden=event.target.value!=="restricted";
  if (event.target.id==="transfer-source") updateTransferWarehouses();
  if (event.target.matches("[data-qr-group-select]")) {
    for (const option of event.target.closest("[data-qr-group]").querySelectorAll("[data-qr-item-label]:not([hidden]) [data-qr-eligible]")) {
      setQrItemChecked(option,event.target.checked);
    }
    updateQrGroupSelection();
  } else if (event.target.matches("[data-qr-item]")) {
    setQrItemChecked(event.target,event.target.checked);
    updateQrGroupSelection();
  }
});

function updatePageSearch(input) {
  if (input.matches("[data-picker-search]")) return filterSearchPicker(input);
  if (input.form?.id==="member-access-search" && input.name==="q") state.memberDraft=input.value;
  if (input.id==="warehouse-location-search") {
    if (state.warehouseLocationSearch===input.value) return;
    state.warehouseLocationSearch=input.value;
    state.warehousePage=1;
    state.locationSelection=new Set();
  }
  if (input.id==="inventory-search") {
    if (state.search===input.value) return;
    state.search=input.value;
  }
  if (!["warehouse-location-search","inventory-search"].includes(input.id)) return;
  const {id,selectionStart,selectionEnd}=input;
  render();
  const replacement=document.getElementById(id);
  replacement?.focus({preventScroll:true});
  replacement?.setSelectionRange(selectionStart,selectionEnd);
}
document.addEventListener("input",(event)=>{
  if (!event.isComposing) updatePageSearch(event.target);
});
document.addEventListener("compositionend",(event)=>updatePageSearch(event.target));

document.addEventListener("change", async (event) => {
  if (event.target.id==="intake-add-item") {
    const input=event.target;
    const itemId=Number(input.value);
    input.value="";
    const picker=input.closest("[data-search-picker]");
    picker.querySelector("[data-picker-text]").textContent="搜索并添加物品";
    picker.querySelectorAll("[data-picker-option]").forEach(option=>option.setAttribute("aria-selected","false"));
    if (itemId) appendIntakeItem(itemId);
    return;
  }
  if (event.target.id==="stock-document-warehouse") {
    modalRoot.querySelectorAll("[data-new-receipt-class]").forEach(select=>{
      select.innerHTML='<option value="">请选择</option>'+receiptCategoryOptions(Number(event.target.value));
    });
  }
  if (event.target.closest(".stock-document")) updateStockDocumentTotal();
  if (event.target.id==="mobile-claim-location") {
    const select=event.target;
    const {category,locations}=state.claimWarehouse;
    const next=locations.find(location=>location.code===select.value);
    select.value=category;
    const dialog=select.closest("[data-modal]");
    if (!next || next.code===category || dialog.querySelector("[data-pending]")) return;
    const {lines,invalid}=employeeClaimSelection();
    if ((invalid || lines.length) && !window.confirm("切换领取位置会清空已选物品，是否继续？")) return;
    const note=dialog.querySelector("#claim-note").value;
    const controls=Array.from(dialog.querySelectorAll("input:enabled,select:enabled,button:enabled:not(.modal-close)"));
    controls.forEach(control=>control.disabled=true);
    try {
      await openDesktopSelection(next.code,next.id,null,locations,select);
      const input=modalRoot.querySelector("#claim-note");
      if (input && state.claimWarehouse.locations===locations) input.value=note;
    } catch(error) { toast(error.message); }
    finally { controls.forEach(control=>control.disabled=false); }
    return;
  }
  if (event.target.matches("#toolkit-proxy-all, [data-toolkit-recipient]")) {
    updateToolkitProxySelection(event.target.id==="toolkit-proxy-all");
    return;
  }
  if (event.target.id==="member-show-all") {
    state.memberShowAll=event.target.checked;
    state.memberPage=1;
    try { await loadMemberAccess(); } catch(error) { toast(error.message); }
    return;
  }
  if (event.target.id==="adjustment-warehouse") {
    const item=state.data.inventory.find(row=>row.id===Number(event.target.dataset.item));
    if (item) try { await warehouseAdjustmentModal(item,event.target.dataset.loss==="1",Number(event.target.value)); }
    catch (error) { toast(error.message); }
    return;
  }
  if (event.target.id==="replenishment-select-all" || event.target.matches("[data-replenishment-select]")) {
    state.replenishmentSelection ||= new Set();
    const boxes=event.target.id==="replenishment-select-all" ? app.querySelectorAll("[data-replenishment-select]") : [event.target];
    for (const box of boxes) {
      box.checked=event.target.checked;
      const id=Number(box.value);
      if (box.checked) state.replenishmentSelection.add(id);
      else state.replenishmentSelection.delete(id);
    }
    syncReplenishmentSelection();
    return;
  }
  if (event.target.matches("[data-office-transfer-select], [data-office-transfer-all]")) {
    state.officeTransferSelection ||= new Set();
    const group=event.target.closest(".office-transfer-group");
    const boxes=[...group.querySelectorAll("[data-office-transfer-select]")];
    const all=group.querySelector("[data-office-transfer-all]");
    for (const box of event.target===all?boxes:[event.target]) {
      box.checked=event.target.checked;
      const key=`${box.dataset.source}:${box.value}`;
      if (box.checked) state.officeTransferSelection.add(key);
      else state.officeTransferSelection.delete(key);
    }
    const count=boxes.filter(box=>box.checked).length;
    all.checked=count===boxes.length;
    all.indeterminate=count>0&&count<boxes.length;
    const button=group.querySelector('[data-action="open-office-transfer-batch"]');
    button.disabled=!count;
    button.textContent=`调拨已选（${count}）`;
    return;
  }
  if (event.target.id==="replenishment-target") {
    state.replenishmentTarget=Number(event.target.value)||1;
    state.replenishmentItem=0;
    state.replenishmentSelection=new Set();
    state.officeTransferSelection=new Set();
    render();
    document.querySelector("#replenishment-target")?.focus();
    try { await loadReplenishmentData(); } catch(error) { toast(error.message); }
    return;
  }
  if (event.target.id==="onboarding-status") { state.onboardingStatus=event.target.value; return render(); }
  if (event.target.id==="onboarding-select-all" || event.target.matches("[data-onboarding-select]")) {
    state.onboardingSelection ||= new Set();
    if (event.target.id==="onboarding-select-all") {
      state.onboardingSelection=new Set(event.target.checked?onboardingCandidates().slice(0,20).map(row=>row.user_id):[]);
    } else if (event.target.checked) state.onboardingSelection.add(event.target.value);
    else state.onboardingSelection.delete(event.target.value);
    updateOnboardingSelection();
    return;
  }
  if (event.target.matches("[data-replenishment-warehouse]")) {
    state.replenishmentWarehouses ||= new Map();
    const warehouseId=Number(event.target.value);
    state.replenishmentWarehouses.set(Number(event.target.dataset.replenishmentWarehouse),warehouseId);
    const details=event.target.closest("details");
    details.querySelector("[data-replenishment-warehouse-name]").textContent=state.data.warehouses.find(row=>row.id===warehouseId)?.name||"请选择仓库";
    details.open=false;
    return;
  }
  if (event.target.id==="member-department") event.target.form.requestSubmit();
  if (event.target.id === "item-category") {
    const subcategory = document.querySelector("#item-subcategory");
    subcategory.replaceChildren(...state.data.subcategories.filter((row) => row.category_id === Number(event.target.value)).map((row) => new Option(row.name,row.id)));
  }
  if (event.target.id === "location-warehouse") { state.locationWarehouse=Number(event.target.value)||1; state.warehousePage=1; state.locationSelection=new Set(); render(); document.querySelector("#location-warehouse")?.focus(); }
  if (event.target.matches("#location-select-filtered, #locations-select-all, [data-location-select]")) {
    const ids=event.target.id==="location-select-filtered" ? state.locationScope.map(item=>item.id) :
      event.target.id==="locations-select-all" ? [...app.querySelectorAll("[data-location-select]")].map(box=>Number(box.dataset.locationSelect)) :
      [Number(event.target.dataset.locationSelect)];
    for (const id of ids) {
      if (event.target.checked) state.locationSelection.add(id); else state.locationSelection.delete(id);
    }
    syncLocationSelection();
    return;
  }
  if (event.target.id === "claim-select-all" || event.target.matches("[data-claim-select]")) {
    state.selectedClaims ||= new Set();
    const all=app.querySelector("#claim-select-all");
    const boxes=[...app.querySelectorAll("[data-claim-select]")];
    for (const box of event.target===all ? boxes : [event.target]) {
      const id=Number(box.dataset.claimSelect);
      box.checked=event.target.checked;
      if (box.checked) state.selectedClaims.add(id); else state.selectedClaims.delete(id);
    }
    all.checked=boxes.every((box)=>box.checked);
    all.indeterminate=!all.checked && boxes.some(box=>box.checked);
    for (const button of app.querySelectorAll('[data-action="claim-address-edit"],[data-action="claim-bulk-delete"]')) button.disabled=!state.selectedClaims.size;
  }
  if (event.target.id === "inventory-location") {
    state.inventoryLocation=event.target.value;
    state.inventoryCategory="";
    state.inventorySubcategory=null;
    render();
    document.querySelector("#inventory-location")?.focus();
  }
  if (event.target.id === "inventory-category") { state.inventoryCategory = event.target.value; state.inventorySubcategory=null; render(); document.querySelector("#inventory-category")?.focus(); }
  if (event.target.id === "inventory-subcategory") { state.inventorySubcategory=Number(event.target.value)||null; render(); focusInventoryResults(); }
  if (event.target.id === "inventory-stock-filter") { state.stockFilter = event.target.value; render(); document.querySelector("#inventory-stock-filter")?.focus(); }
  if (event.target.id === "inventory-file") {
    const source=modalRoot.firstElementChild;
    try { await handleFile(event.target.files?.[0]); }
    catch (error) { if (modalRoot.firstElementChild===source) toast(error.message); }
    finally { event.target.value=""; }
  }
  if (["report-month","report-category","report-item"].includes(event.target.id)) {
    if (event.target.id === "report-month") state.reportMonth = event.target.value;
    if (event.target.id === "report-category") {
      state.reportCategory=event.target.value;
      state.reportItem="";
      document.querySelector("#report-item").closest("[data-search-picker]").outerHTML=reportItemPicker();
    }
    if (event.target.id === "report-item") state.reportItem = event.target.value;
    state.monthlyRows = null;
    updateMonthlyReportView();
    try { await loadMonthlyReport(); } catch (error) { toast(error.message); }
  }
  if (event.target.matches("[data-replenishment-qty]")) {
    const input = event.target;
    const row = state.data.replenishments.find((item) => item.id === Number(input.dataset.replenishmentQty));
    if (!row) return;
    input.disabled = true;
    try { await saveReplenishmentQuantity(row, Number(input.value)); toast("补货数量已保存"); }
    catch (error) { input.value = row.quantity; toast(error.message); }
    finally { input.disabled = false; }
  }
});

modalRoot.addEventListener("input",event=>{
  const input=event.target;
  if (input.matches("[data-stock-quantity],[data-stock-price],[data-new-receipt-unit]")) updateStockDocumentTotal();
  if (input.id!=="supplement-person-search") return;
  const select=modalRoot.querySelector("#supplement-person");
  const term=input.value.trim();
  clearTimeout(input.searchTimer);
  select.hidden=!term;
  select.replaceChildren(new Option(term?"搜索中…":"请选择员工",""));
  if (!term) return;
  input.searchTimer=setTimeout(async()=>{
    try {
      const {rows}=await api("/api/claims/supplement?"+new URLSearchParams({q:term}));
      if (!select.isConnected || input.value.trim()!==term) return;
      select.replaceChildren(new Option(rows.length?"请选择员工":"没有匹配员工",""),
        ...rows.map(row=>new Option(`${row.name} · ${row.department||"部门待确认"}${rows.filter(other=>other.name===row.name&&other.department===row.department).length>1?" · "+row.id:""}`,row.id)));
      if (rows.length===1) select.value=rows[0].id;
    } catch(error) { if (select.isConnected) toast(error.message); }
  },225);
});

modalRoot.addEventListener("submit", async (event) => {
  if (event.target.id==="legacy-claim-search") {
    event.preventDefault();
    const {q,member}=event.target.elements;
    try { await legacyClaimMap(q.value.trim(),member.value.trim()); } catch (error) { toast(error.message); }
    return;
  }
  if (event.target.id==="catalog-form") {
    event.preventDefault();
    const form=event.target;
    const submit=form.querySelector("[data-catalog-save]");
    if (submit.disabled || form.querySelector(".catalog-delete-confirm:not([hidden])")) return;
    const {kind,id,parentId,warehouseId}=form.dataset;
    const data=new FormData(form);
    const name=String(data.get("name")).trim();
    if (!name) return showCatalogError(form,"请输入分类名称");
    const major=kind==="category";
    const action=(id?"update":"create")+(major?"Category":"Subcategory");
    const body={action,name,sortOrder:Number(data.get("sortOrder")),id:Number(id),categoryId:Number(parentId),warehouseId:Number(data.get("warehouseId")||warehouseId)||selectedCatalogWarehouseId()};
    if (major) body.employeeVisible=data.has("employeeVisible");
    if (form.elements.generateClaimQr) body.generateClaimQr=data.has("generateClaimQr");
    submit.disabled=true;
    form.dataset.saving="1";
    showCatalogError(form,"");
    try { await api("/api/catalog",{method:"POST",body:JSON.stringify(body)}); }
    catch (error) { return showCatalogError(form,error.message || "保存失败"); }
    finally { submit.disabled=false; delete form.dataset.saving; }
    closeModal();
    const message=body.generateClaimQr ? (body.employeeVisible?"已生成申领二维码":"已生成申领二维码，员工领用尚未开放") :
      major && !id ? "已创建大类，未生成二维码" : "分类已保存";
    try { await refresh(message); }
    catch (error) { toast(error.message || "分类已保存，页面刷新失败"); }
    return;
  }
  if (event.target.id !== "employee-claim-search") return;
  event.preventDefault();
  try { await employeeHistoryModal(String(new FormData(event.target).get("q") || "")); }
  catch (error) { toast(error.message); }
});

app.addEventListener("submit", async (event) => {
  if (event.target.id==="stock-accounting-filter") {
    event.preventDefault();
    const {month,...filters}=Object.fromEntries(new FormData(event.target));
    state.accountingMonth=month;
    state.accountingFilters=filters;
    try { await loadStockAccounting(); } catch(error) { toast(error.message); }
    return;
  }
  if (event.target.id==="toolkit-proxy-filter" || event.target.id==="intake-history-filters") {
    event.preventDefault();
    const filters=Object.fromEntries(new FormData(event.target));
    try {
      if (event.target.id==="toolkit-proxy-filter") {
        state.toolkitProxyFilters=filters;
        await loadToolkitProxy();
      } else {
        state.receiptFilters=filters;
        await loadIntakeHistory();
      }
    } catch(error) { toast(error.message); }
    return;
  }
  if (event.target.id==="approval-filters") {
    event.preventDefault();
    state.approvalFilters=Object.fromEntries(new FormData(event.target));
    state.approvalPage=1;
    try { await loadDesktopApprovals(); } catch (error) { toast(error.message); }
    return;
  }
  if (event.target.id==="onboarding-search") {
    event.preventDefault();
    state.onboardingQuery=String(new FormData(event.target).get("q")||"").trim();
    try { await loadOnboardingInvites(); } catch (error) { toast(error.message); }
    return;
  }
  if (event.target.id==="member-access-search") {
    event.preventDefault();
    const filters=new FormData(event.target);
    state.memberQuery=String(filters.get("q")||"").trim();
    state.memberDepartment=String(filters.get("department")||"");
    state.memberPage=1;
    try { await loadMemberAccess(); } catch(error) { toast(error.message); }
    return;
  }
  if (event.target.id !== "claim-filters") return;
  event.preventDefault();
  const filters = Object.fromEntries(new FormData(event.target));
  if (filters.from && filters.to && filters.from > filters.to) return toast("开始日期不能晚于结束日期");
  const key = filters.departmentKey;
  delete filters.departmentKey;
  state.claimFilters = {...state.claimFilters,...filters,department_id:key.startsWith("id:") ? key.slice(3) : "",department:key.startsWith("name:") ? key.slice(5) : "",legacy_department:key.startsWith("name:") ? "1" : ""};
  delete state.claimFilters.claim;
  state.claimPage = 1;
  state.claimReport = null;
  render();
  try { await loadClaims(); } catch (error) { toast(error.message); }
});

document.addEventListener("dragover", (event) => { if(event.target.closest("#import-zone")){event.preventDefault();event.target.closest("#import-zone").classList.add("dragging")}});
document.addEventListener("dragleave", (event) => event.target.closest("#import-zone")?.classList.remove("dragging"));
document.addEventListener("drop", async (event) => { const zone=event.target.closest("#import-zone"); if(zone){event.preventDefault();zone.classList.remove("dragging");try { await handleFile(event.dataTransfer?.files?.[0]); } catch (error) { toast(error.message); }} });

init();
