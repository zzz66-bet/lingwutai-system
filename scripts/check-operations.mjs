import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFileSync,readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker, {processDingTalkTodos,processReviewNotifications,sendToolkitTestInvite} from "../dist/server/index.js";

const sqlite=new DatabaseSync(":memory:");
sqlite.exec("PRAGMA foreign_keys=ON");
const migrations=readdirSync("drizzle").filter(file=>/^\d+_.+\.sql$/.test(file)).sort();
for (const name of migrations.filter(file=>file<"0024")) sqlite.exec(readFileSync("drizzle/"+name,"utf8"));
sqlite.exec(`INSERT INTO users(user_id,name,role,department_id,department_name,hired_at,hired_synced_at) VALUES
  ('employee','普通员工','employee','dep','行政',0,1),('admin','管理员','admin','dep','行政',0,1),
  ('reviewer','审批员','employee','dep','行政',0,1),('legacy:dingtalk-snapshot','原表','employee',NULL,NULL,NULL,1);
  INSERT INTO categories(id,name,code,employee_visible) VALUES (1,'办公用品','office',1),(2,'礼品','gift',1);
  INSERT INTO subcategories(id,category_id,name,code) VALUES (1,1,'办公文具','stationery'),(2,2,'赠品','small-gifts');
  INSERT INTO items(id,subcategory_id,name,unit,stock,safety_stock) VALUES
    (1,1,'签字笔','支',100,5),(2,2,'礼盒','盒',1,0),(3,1,'档案夹','个',0,3),(4,1,'胶带','卷',50,5),(5,1,'便签','包',10,0);
  INSERT INTO warehouse_stock(warehouse_id,item_id,quantity) VALUES (2,4,50),(2,5,0);
  INSERT INTO directory_members(user_id,name,is_admin) VALUES ('employee','普通员工',0);
  INSERT INTO claim_qrs(code,name,target) VALUES ('welcome-kit','新人礼包','welcome-kit');
  INSERT INTO member_access(user_id,permissions,notify_review,updated_by) VALUES ('reviewer','["review"]',1,'admin');
  INSERT INTO replenishments(id,item_id,suggested_quantity,quantity,created_by) VALUES (1,3,2,2,'admin');
  INSERT INTO claims(user_id,user_name,department_name,item_id,quantity,status,request_key)
    VALUES ('legacy:dingtalk-snapshot','历史员工','行政',1,1,'completed','legacy:dingtalk-notable:r001');`);
for (const name of migrations.filter(file=>file>="0024")) sqlite.exec(readFileSync("drizzle/"+name,"utf8"));
assert.equal(sqlite.prepare("SELECT name FROM claim_qrs WHERE code='welcome-kit'").get().name,"入职工具包");
const DB={
  prepare(sql) {
    const prepared=sqlite.prepare(sql);
    const bind=(...values)=>({
      first:()=>prepared.get(...values)??null,all:()=>({results:prepared.all(...values)}),
      run:()=>{const r=prepared.run(...values);return {meta:{changes:r.changes,last_row_id:r.lastInsertRowid}};}
    });
    return {bind,...bind()};
  },
  batch(statements) {
    sqlite.exec("BEGIN IMMEDIATE");
    try {const values=statements.map(s=>s.run());sqlite.exec("COMMIT");return values;}
    catch(error){sqlite.exec("ROLLBACK");throw error;}
  },
};
const env={DB,PRODUCTION_LOCAL:true,PUBLIC_BASE_URL:"https://lingwutai.test",SESSION_SECRET:"local-operation-test-session-key-only",LOCAL_REVIEW_NOTIFICATIONS:[]};
const origin=env.PUBLIC_BASE_URL;
async function request(path,userId,method="GET",body,expected=200,agent="DingTalk Windows") {
  const user={id:userId,name:userId,source:"dingtalk",role:userId==="admin"?"admin":"employee"};
  const payload=Buffer.from(JSON.stringify({user,exp:Date.now()+60000})).toString("base64url");
  const cookie=payload+"."+createHmac("sha256",env.SESSION_SECRET).update(payload).digest("base64url");
  const response=await worker.fetch(new Request(origin+path,{
    method,headers:{cookie:"lw_session="+cookie,"user-agent":agent,"content-type":"application/json"},
    body:body===undefined?undefined:JSON.stringify(body)
  }),env,{});
  const data=await response.json();
  assert.equal(response.status,expected,path+" "+JSON.stringify(data));
  return data;
}
const apply=(key,categoryCode,itemId,quantity=1)=>request("/api/desktop-claims","employee","POST",
  {categoryCode,warehouseId:1,lines:[{itemId,quantity}],requestKey:key});
const balance=(warehouse,item)=>sqlite.prepare("SELECT * FROM available_warehouse_inventory WHERE warehouse_id=? AND item_id=?").get(warehouse,item);

assert.equal((await request("/api/bootstrap","employee")).user.role,"employee");
sqlite.exec("UPDATE items SET storage_warehouse_id=2");
assert((await request("/api/bootstrap","admin")).inventory.every(item=>item.storage_warehouse_id===2));
const splitInventory=(await request("/api/bootstrap","admin")).inventoryWarehouseBalances;
assert.deepEqual(splitInventory.filter(row=>row.item_id===1).map(row=>[row.warehouse_id,row.quantity]),[[1,balance(1,1).quantity],[2,0]]);
assert.deepEqual(splitInventory.filter(row=>row.item_id===4).map(row=>[row.warehouse_id,row.quantity]),[[1,0],[2,50]]);
assert.equal(splitInventory.find(row=>row.item_id===1&&row.warehouse_id===2).stock_recorded,0);
assert.equal(splitInventory.find(row=>row.item_id===5&&row.warehouse_id===2).stock_recorded,1);
assert.equal((await request("/api/replenishments/generate","admin","POST",{warehouseId:2,itemId:1})).generated,0);
assert.deepEqual((await request("/api/bootstrap","employee")).inventoryWarehouseBalances,[]);
const before=balance(1,1).quantity;
const approvals=[];
for (const agent of ["DingTalk Android","iPhone Mobile DingTalk"]) {
  const plan=await request("/api/desktop-claims?category=office&warehouse=1","employee","GET",undefined,200,agent);
  assert.equal(plan.stock.find(row=>row.item_id===1).quantity,before-approvals.length);
  assert(!plan.stock.some(row=>row.item_id===2));
  const body={categoryCode:"office",warehouseId:1,lines:[{itemId:1,quantity:1}],requestKey:"ordinary-test-"+(approvals.length+1)};
  const order=await request("/api/desktop-claims","employee","POST",body,200,agent);
  assert.equal(order.status,"pending");
  assert.equal((await request("/api/desktop-claims","employee","POST",body,200,agent)).id,order.id);
  approvals.push(order);
  await request("/api/desktop-claims?category=welcome-kit","employee","GET",undefined,403,agent);
}
for (let index=3;index<=25;index++) approvals.push(await apply("ordinary-test-"+index,"office",1));
assert.equal(balance(1,1).quantity,before);
assert.equal(balance(1,1).held,25);
assert.equal((await request("/api/desktop-claims?page=1&status=pending","reviewer")).rows[0].id,approvals[0].id);
assert.equal((await request("/api/desktop-claims?page=2&status=pending","reviewer")).rows.length,5);
assert.equal((await request("/api/desktop-claims?id="+approvals[24].id,"reviewer")).rows[0].id,approvals[24].id);
assert.equal((await request("/api/desktop-claims?after="+approvals[0].id,"reviewer")).total,24);
assert.equal((await request("/api/desktop-claims?"+new URLSearchParams({q:"行政 签字笔"}),"reviewer")).total,25);
assert.equal(env.LOCAL_REVIEW_NOTIFICATIONS.length,25);
await processReviewNotifications(env);
assert.equal(env.LOCAL_REVIEW_NOTIFICATIONS.length,25);

const reserved=await apply("gift-reservation-first","gift",2);
await request("/api/desktop-claims","employee","POST",{categoryCode:"gift",warehouseId:1,lines:[{itemId:2,quantity:1}],requestKey:"gift-reservation-second"},409);
await request("/api/desktop-claims/review","employee","POST",{id:reserved.id,action:"withdraw"});
assert.equal(balance(1,2).available,1);
const gift=await apply("gift-reservation-third","gift",2);
const batch=await request("/api/desktop-claims/batch-review","reviewer","POST",{ids:[approvals[0].id,gift.id,approvals[1].id]});
assert.deepEqual(batch.results.map(row=>row.ok),[true,false,true]);
assert.equal(balance(1,1).quantity,before-2);
assert.equal(balance(1,1).held,23);
assert.equal((await request("/api/warehouses/transfer","admin","POST",
  {itemId:1,sourceId:1,destinationId:2,quantity:1,requestKey:"blocked-office-transfer"},409)).error,"TRANSFER_DIRECTION");
assert.equal((await request("/api/warehouses/transfer","admin","POST",
  {sourceId:1,destinationId:2,lines:[{itemId:1,quantity:1}],requestKey:"blocked-office-batch"},409)).error,"TRANSFER_DIRECTION");
assert.throws(()=>sqlite.prepare(`INSERT INTO warehouse_transfers(item_id,source_id,destination_id,quantity,actor_id,request_key)
  VALUES (1,1,2,1,'admin','blocked-office-database')`).run(),/TRANSFER_DIRECTION/);
const multi=await request("/api/desktop-claims","employee","POST",{categoryCode:"office",warehouseId:1,
  lines:[{itemId:1,quantity:1},{itemId:5,quantity:1}],requestKey:"grouped-statistics-test"});
await request("/api/desktop-claims/review","reviewer","POST",{id:multi.id,action:"approve"});

await request("/api/items/3","admin","DELETE",undefined,409);
sqlite.exec("UPDATE items SET active=0 WHERE id=3");
assert.equal((await request("/api/replenishments/1/complete","admin","POST",{quantity:2,warehouseId:2})).completed,0);
await request("/api/replenishments/1/cancel","admin","POST",{});
assert.equal((await request("/api/replenishments/generate","admin","POST",{warehouseId:1,itemId:4})).generated,1);
await request("/api/items/4","admin","PATCH",{warehouseId:2,expectedWarehouseStock:50,lossQuantity:3,reason:"独立测试盘亏"});
assert.equal(balance(2,4).quantity,47);
assert.equal(balance(1,4).quantity,0);
const movements=await request("/api/inventory/movements?item=4","admin");
assert.equal(movements.rows[0].warehouse_name,"二号仓");
const advice=await request("/api/bootstrap","admin");
assert(advice.transferSuggestions.some(row=>row.item_id===4&&row.warehouse_id===2));
assert(advice.warehouseShortages.some(row=>row.item_id===5&&row.warehouse_id===2&&!row.pending));
await request("/api/warehouses/transfer","admin","POST",
  {sourceId:2,destinationId:1,lines:[{itemId:4,quantity:2}],requestKey:"warehouse-to-office"});
assert.equal(balance(1,4).quantity,2);
assert.equal(balance(2,4).quantity,45);
assert.equal((await request("/api/replenishments/generate","admin","POST",{warehouseId:2,itemId:5})).generated,1);
assert((await request("/api/bootstrap","admin")).warehouseShortages.some(row=>row.item_id===5&&row.warehouse_id===2&&row.pending));

const original=(await request("/api/legacy-claim-owners?q=历史员工","admin")).rows[0];
assert(original);
assert(!(await request("/api/claims?scope=mine","employee")).rows.some(row=>row.id===original.id));
await request("/api/legacy-claim-owners","admin","POST",{ids:[original.id],userId:"employee"});
assert((await request("/api/claims?scope=mine&claim="+original.id,"employee")).rows.some(row=>row.id===original.id));
assert.equal((await request("/api/claims?scope=mine&claim="+original.id,"reviewer")).total,0);
const stats=await request("/api/claims?summary=1","admin");
assert.equal(stats.summary.orders,4);
assert.equal(stats.summary.lines,5);
const grouped=await request("/api/claims?grouped=1","admin");
assert.equal(grouped.total,stats.summary.orders);
assert.equal(grouped.rows.length,stats.summary.lines);
sqlite.prepare("UPDATE items SET sku='OFF-001' WHERE id=1").run();
sqlite.prepare("UPDATE claims SET warehouse_name='行政办公室',warehouse_address='三楼东侧' WHERE id=?").run(original.id);
const matchingClaims=await request("/api/claims?"+new URLSearchParams({q:" 三楼东侧　ＯＦＦ-００１  历史员工 "}),"admin");
assert.deepEqual(matchingClaims.rows.map(row=>row.id),[original.id]);
const personalSearch="/api/claims?"+new URLSearchParams({scope:"mine",q:"三楼东侧 off-001"});
assert.deepEqual((await request(personalSearch,"employee")).rows.map(row=>row.id),[original.id]);
assert.equal((await request(personalSearch,"reviewer")).total,0);
assert.equal((await request("/api/member-access?"+new URLSearchParams({q:"行政 ＥＭＰＬＯＹＥＥ"}),"admin")).total,1);

sqlite.exec(`INSERT INTO member_access(user_id,permissions,notify_review,updated_by) VALUES
  ('admin','["inventory"]',0,'reviewer')`);
const own=await request("/api/desktop-claims","admin","POST",{categoryCode:"office",warehouseId:1,
  lines:[{itemId:1,quantity:1}],requestKey:"own-approval-test-v31"});
const ownNotices=env.LOCAL_REVIEW_NOTIFICATIONS.filter(row=>row.id===own.id);
assert(ownNotices.some(row=>row.userIds.includes("admin")));
assert(ownNotices.some(row=>row.userIds.includes("reviewer")));
assert.equal(new URL(new URL(ownNotices[0].appLink).searchParams.get("url")).searchParams.get("approval"),String(own.id));
const localMessages=env.LOCAL_REVIEW_NOTIFICATIONS;
delete env.LOCAL_REVIEW_NOTIFICATIONS;
const mine=await request("/api/desktop-claims?scope=mine&id="+own.id,"admin","GET",undefined,200,"Mozilla/5.0");
assert.equal(mine.rows[0].can_review,true);
await request("/api/desktop-claims","admin","GET",undefined,403);
await request("/api/desktop-claims/review","admin","POST",{id:approvals[2].id,action:"approve"},403);
await request("/api/desktop-claims/review","employee","POST",{id:approvals[2].id,action:"approve"},403);
const balanceBeforeSelf=balance(1,1).quantity;
await request("/api/desktop-claims/review","admin","POST",{id:own.id,action:"approve"},200,"Mozilla/5.0");
assert.equal(balance(1,1).quantity,balanceBeforeSelf-1);
await request("/api/desktop-claims/review","admin","POST",{id:own.id,action:"approve"},409);
env.LOCAL_REVIEW_NOTIFICATIONS=localMessages;

sqlite.exec(`UPDATE member_access SET permissions='["inventory","review","settings","claims"]',notify_review=1 WHERE user_id='admin'`);
delete env.LOCAL_REVIEW_NOTIFICATIONS;
Object.assign(env,{DINGTALK_ROBOT_CODE:"local-test",DINGTALK_ROBOT_APP_KEY:"test-key",DINGTALK_ROBOT_APP_SECRET:"test-secret"});
const network=globalThis.fetch;
const attempts=[];
let failAdmin=true;
try {
  globalThis.fetch=async(input,options)=>{
    if (String(input).endsWith("/oauth2/accessToken")) return Response.json({accessToken:"test"});
    if (String(input).endsWith("/oToMessages/batchSend")) {
      const peer=JSON.parse(options.body).userIds[0];
      attempts.push(peer);
      if (peer==="admin" && failAdmin) return Response.json({}, {status:503});
      return Response.json({processQueryKey:"test-"+peer});
    }
    throw new Error("Unexpected network request");
  };
  const asyncOrder=await apply("durable-notification-test","office",1);
  assert.equal(asyncOrder.noticeStatus,"pending");
  assert.deepEqual(attempts,[]);
  await processReviewNotifications(env);
  assert.deepEqual(attempts.sort(),["admin","reviewer"]);
  assert.equal(sqlite.prepare("SELECT notice_status FROM desktop_claim_requests WHERE id=?").get(asyncOrder.id).notice_status,"partial");
  failAdmin=false;
  attempts.length=0;
  await request("/api/desktop-claims/review","reviewer","POST",{id:asyncOrder.id,action:"notify"});
  await processReviewNotifications(env);
  assert.deepEqual(attempts,["admin"]);
  assert.equal(sqlite.prepare("SELECT notice_status FROM desktop_claim_requests WHERE id=?").get(asyncOrder.id).notice_status,"sent");
} finally {
  globalThis.fetch=network;
}
const existingImportStock=sqlite.prepare("SELECT stock FROM items WHERE id=1").get().stock;
const importRows=[
  {category:"办公用品",subcategory:"办公文具",name:"签字笔",sku:"",unit:"支",stock:existingImportStock,safetyStock:5,expectedStock:existingImportStock},
  {category:"办公用品",subcategory:"办公文具",name:"新文具",unit:"件",stock:2,safetyStock:1,expectedStock:null}
];
await request("/api/inventory/import","admin","POST",{rows:importRows});
assert.equal(sqlite.prepare("SELECT sku FROM items WHERE id=1").get().sku,"OFF-001");
const newSku=sqlite.prepare("SELECT sku FROM items WHERE name='新文具'").get().sku;
assert.match(newSku,/^LW-[0-9A-F]{16}$/);
await request("/api/inventory/import","admin","POST",{rows:[{...importRows[1],expectedStock:2}]});
assert.equal(sqlite.prepare("SELECT sku FROM items WHERE name='新文具'").get().sku,newSku);
sqlite.prepare("UPDATE warehouses SET name='行政仓库' WHERE id=2").run();
const quickRow={...importRows[1],name:"批量新增测试",stock:6,warehouseName:"行政仓库",createOnly:true};
assert.deepEqual((await request("/api/inventory/import","admin","POST",{rows:[quickRow],validateOnly:true})).issues,[]);
assert.equal(sqlite.prepare("SELECT 1 FROM items WHERE name=?").get(quickRow.name),undefined);
await request("/api/inventory/import","admin","POST",{rows:[quickRow]});
const quick=sqlite.prepare("SELECT id,stock,storage_warehouse_id FROM items WHERE name=?").get(quickRow.name);
assert.equal(quick.storage_warehouse_id,2);
assert.equal(balance(2,quick.id).quantity,6);
assert.equal((await request("/api/inventory/import","admin","POST",{
  rows:[{...quickRow,createOnly:false,expectedStock:6,stock:0}],validateOnly:true
})).issues.length,1);
assert.equal(balance(2,quick.id).quantity,6);
assert.equal(balance(1,quick.id).quantity,0);
await request("/api/inventory/import","admin","POST",{rows:[quickRow]},409);
const mixedNew={...quickRow,createOnly:false,name:"完整模板仓库建档",stock:4};
await request("/api/inventory/import","admin","POST",{rows:[mixedNew]});
const mixed=sqlite.prepare("SELECT id,unit FROM items WHERE name=?").get(mixedNew.name);
assert.equal(balance(2,mixed.id).quantity,4);
assert.equal(balance(1,mixed.id).quantity,0);
const mixedUpdate={...mixedNew,unit:"",stock:5,expectedStock:4,expectedOfficeStock:0};
const staleImport={...mixedUpdate,expectedOfficeStock:1};
assert.equal((await request("/api/inventory/import","admin","POST",{rows:[staleImport],validateOnly:true})).issues.length,1);
await request("/api/inventory/import","admin","POST",{rows:[{...mixedNew,name:"整批回滚验证"},staleImport]},409);
assert.equal(sqlite.prepare("SELECT id FROM items WHERE name='整批回滚验证'").get(),undefined);
await request("/api/inventory/import","admin","POST",{rows:[mixedUpdate]});
assert.equal(sqlite.prepare("SELECT unit FROM items WHERE id=?").get(mixed.id).unit,mixed.unit);
assert.equal(balance(2,mixed.id).quantity,4);
assert.equal(balance(1,mixed.id).quantity,1);
const branchCreate={name:"分仓覆盖新建",category:"办公用品",subcategory:"办公文具",warehouseName:"行政仓库",
  stock:8,unit:"包",sku:"",safetyStock:3,expectedItemId:null,expectedWarehouseStock:null};
const branchUpdate={...branchCreate,name:mixedNew.name,stock:0,unit:"",expectedItemId:mixed.id,expectedWarehouseStock:4};
const branchImport=(rows,validateOnly=false,expected=200)=>request("/api/inventory/import","admin","POST",
  {quantityMode:"warehouse",rows,validateOnly},expected);
assert.deepEqual((await branchImport([branchUpdate,branchCreate],true)).issues,[]);
assert.equal((await branchImport([branchUpdate,branchCreate])).imported,2);
assert.equal(balance(2,mixed.id).quantity,0);
assert.equal(balance(1,mixed.id).quantity,1);
assert.equal(sqlite.prepare("SELECT safety_stock FROM items WHERE id=?").get(mixed.id).safety_stock,1);
const branchNew=sqlite.prepare("SELECT id,sku,unit,storage_warehouse_id FROM items WHERE name=?").get(branchCreate.name);
assert.match(branchNew.sku,/^LW-[0-9A-F]{16}$/);
assert.equal(branchNew.unit,"包");
assert.equal(branchNew.storage_warehouse_id,2);
assert.equal(balance(2,branchNew.id).quantity,8);
assert.equal(balance(1,branchNew.id).quantity,0);
sqlite.prepare("UPDATE items SET unit='' WHERE id=?").run(branchNew.id);
await branchImport([{...branchCreate,expectedItemId:branchNew.id,expectedWarehouseStock:8}]);
assert.equal(sqlite.prepare("SELECT unit FROM items WHERE id=?").get(branchNew.id).unit,"包");
const unitConflict={...branchCreate,unit:"盒",expectedItemId:branchNew.id,expectedWarehouseStock:8};
assert.equal((await branchImport([unitConflict],true)).issues[0].message,"单位与已有档案不一致");
const staleBranch={...branchUpdate,stock:5};
assert.equal((await branchImport([staleBranch],true)).issues.length,1);
await branchImport([{...branchCreate,name:"分仓覆盖整批不写入"},staleBranch],false,409);
assert.equal(sqlite.prepare("SELECT id FROM items WHERE name='分仓覆盖整批不写入'").get(),undefined);
const countPath="/api/inventory/warehouse-count";
const countRows=[
  {itemId:quick.id,expected:6,quantity:0,recorded:true},
  {itemId:4,expected:balance(2,4).quantity,quantity:balance(2,4).quantity,recorded:true}
];
const stale={...countRows[1],expected:countRows[1].expected+1};
assert.deepEqual((await request(countPath,"admin","POST",{warehouseId:2,reason:"盘点验证",rows:[countRows[0],stale]},409)).itemIds,[4]);
assert.equal(balance(2,quick.id).quantity,6);
assert.equal((await request(countPath,"admin","POST",{warehouseId:2,reason:"盘点验证",rows:countRows})).count,2);
assert.equal(balance(2,quick.id).quantity,0);
const registerWarehouse=(itemIds)=>request("/api/warehouses/locations","admin","POST",
  {action:"register-warehouse",warehouseId:1,itemIds},itemIds.includes(99999)?409:200);
await registerWarehouse([quick.id,99999]);
assert.equal(sqlite.prepare("SELECT storage_warehouse_id FROM items WHERE id=?").get(quick.id).storage_warehouse_id,2);
assert.equal((await registerWarehouse([quick.id])).assigned,1);
assert.equal(sqlite.prepare("SELECT storage_warehouse_id FROM items WHERE id=?").get(quick.id).storage_warehouse_id,1);
assert.equal(balance(2,quick.id).quantity,0);
assert.equal(balance(1,quick.id).quantity,0);
sqlite.exec(`WITH RECURSIVE seeds(id) AS (VALUES(1000) UNION ALL SELECT id+1 FROM seeds WHERE id<1200)
  INSERT INTO items(id,subcategory_id,name,unit,stock,safety_stock,active)
  SELECT id,1,'批量位置测试-'||id,'件',0,0,CASE WHEN id=1200 THEN 0 ELSE 1 END FROM seeds`);
const largeSelection=Array.from({length:201},(_,index)=>1000+index);
assert.equal((await registerWarehouse(largeSelection)).assigned,201);
assert.equal(sqlite.prepare("SELECT COUNT(*) AS total FROM items WHERE id BETWEEN 1000 AND 1200 AND storage_warehouse_id=1").get().total,201);
const legacyLocation=sqlite.prepare("INSERT INTO warehouse_locations(warehouse_id,name) VALUES (2,'旧领用库位')").run().lastInsertRowid;
sqlite.prepare("INSERT INTO claim_qrs(code,name,target,warehouse_id,location_id,item_ids) VALUES ('qr-old-warehouse-test','旧二维码','custom-items',2,?,'[4]')").run(legacyLocation);
const warehouseQr=await request("/api/claim-qrs?code=qr-old-warehouse-test","employee");
assert.equal(warehouseQr.qr.location_id,null);
assert(warehouseQr.balances.some(row=>row.item_id===4&&row.quantity>0));
const warehouseClaim=await request("/api/claims/category","employee","POST",{
  qrCode:"qr-old-warehouse-test",warehouseId:2,requestKey:"warehouse-only-qr-test",lines:[{itemId:4,quantity:1}]
});
assert.equal(sqlite.prepare("SELECT location_id FROM desktop_claim_requests WHERE id=?").get(warehouseClaim.id).location_id,null);
await request("/api/desktop-claims/review","admin","POST",{id:warehouseClaim.id,action:"approve"});
sqlite.exec(`UPDATE warehouses SET name='行政办公室' WHERE id=1;
  INSERT INTO categories(name,code,warehouse_id) VALUES ('办公用品','wh2-office',2);
  INSERT INTO subcategories(category_id,name,code,warehouse_id)
    SELECT id,'办公文具','wh2-stationery',2 FROM categories WHERE code='wh2-office'`);
const branchSub=sqlite.prepare("SELECT id FROM subcategories WHERE code='wh2-stationery'").get();
await request("/api/catalog","admin","POST",{action:"createItem",warehouseId:2,subcategoryId:branchSub.id,
  name:"分仓建档测试",stock:11,safetyStock:0,unit:"个"});
const manualItem=sqlite.prepare("SELECT id FROM items WHERE name='分仓建档测试'").get();
assert.equal(balance(1,manualItem.id).quantity,0);
assert.equal(balance(2,manualItem.id).quantity,11);
const editPath="/api/items/"+manualItem.id;
const edit={warehouseId:2,stock:5,expectedStock:11,reason:"分仓修正",subcategoryId:branchSub.id};
await request(editPath,"admin","PATCH",edit);
assert.equal(balance(2,manualItem.id).quantity,5);
assert.equal(balance(1,manualItem.id).quantity,0);
await request(editPath,"admin","PATCH",{...edit,name:"过期编辑"},409);
await request(editPath,"admin","PATCH",{...edit,expectedStock:5,subcategoryId:1,name:"错误分类"},409);
assert.equal(sqlite.prepare("SELECT name FROM items WHERE id=?").get(manualItem.id).name,"分仓建档测试");
await request("/api/items/4","admin","PATCH",{warehouseId:1,subcategoryId:2});
assert.equal(sqlite.prepare("SELECT subcategory_id FROM items WHERE id=4").get().subcategory_id,2);
await request("/api/onboarding-invites","admin");
env.LOCAL_ONBOARDING_NOTIFICATIONS=[];
await request("/api/onboarding-invites","admin","POST",{userId:"employee"},403);
assert.equal(env.LOCAL_ONBOARDING_NOTIFICATIONS.length,0);
sqlite.prepare("UPDATE claim_qrs SET target='custom-items',item_ids='[1]',warehouse_id=1 WHERE code='welcome-kit'").run();
const testInvite=await sendToolkitTestInvite(env,"普通员工");
assert.equal(testInvite.status,200);
assert.equal(env.LOCAL_ONBOARDING_NOTIFICATIONS.length,1);
const inviteCode=new URL(env.LOCAL_ONBOARDING_NOTIFICATIONS[0].url).searchParams.get("invite");
const invitePath="/api/onboarding-claim?code="+inviteCode;
await request(invitePath,"admin","GET",undefined,404);
const toolkit=await request(invitePath,"employee");
assert.equal(toolkit.title,"入职工具包");
const fetchBeforeTodos=globalThis.fetch;
const externalTodos=new Map();
const todoEnv={...env,DINGTALK_CLIENT_ID:"test-app",DINGTALK_CLIENT_SECRET:"test-secret"};
let simulateLostCreateResponse=true;
globalThis.fetch=async (input,options)=>{
  const url=new URL(input);
  if (url.pathname==="/v1.0/oauth2/accessToken") return Response.json({accessToken:"test-token"});
  if (url.pathname==="/topapi/v2/user/get")
    return Response.json({errcode:0,result:{unionid:"union-"+JSON.parse(options.body).userid}});
  const [,unionId,pathId]=url.pathname.match(/^\/v1\.0\/todo\/users\/([^/]+)\/tasks(?:\/(.+))?$/);
  if (options.method==="POST") {
    const data=JSON.parse(options.body);
    assert.equal(url.searchParams.get("operatorId"),unionId);
    assert.deepEqual(data.executorIds,[unionId]);
    assert.equal(data.creatorId,unionId);
    const existing=externalTodos.get(data.sourceId);
    if (existing) return Response.json({code:"todo.taskCreate.sourceIdRepeated"},{status:400});
    const task={id:"task"+externalTodos.size,...data,done:false};
    externalTodos.set(data.sourceId,task);
    if (simulateLostCreateResponse) {simulateLostCreateResponse=false;throw new Error("network timeout");}
    return Response.json(task);
  }
  if (options.method==="GET") {
    const task=externalTodos.get(pathId.split("/")[1]);
    return task?Response.json(task):Response.json({}, {status:404});
  }
  const task=[...externalTodos.values()].find(item=>item.id===pathId&&item.executorIds[0]===unionId);
  assert.equal(options.method,"PUT");
  assert.equal(JSON.parse(options.body).done,true);
  task.done=true;
  return Response.json({id:task.id});
};
for (let batch=0;batch<12;batch++) {
  await processDingTalkTodos(todoEnv);
  if ([...externalTodos.values()].some(task=>task.subject==="入职工具包待申领")) break;
}
const toolkitTodo=[...externalTodos.values()].find(task=>task.subject==="入职工具包待申领");
assert.ok(toolkitTodo,JSON.stringify(sqlite.prepare("SELECT kind,last_error FROM dingtalk_todos WHERE last_error IS NOT NULL LIMIT 5").all()));
assert.equal(toolkitTodo.executorIds[0],"union-employee");
assert.equal(new URL(new URL(toolkitTodo.detailUrl.appUrl).searchParams.get("url")).searchParams.get("invite"),inviteCode);
const countBeforeRetry=externalTodos.size;
await processDingTalkTodos(todoEnv);
assert.equal(externalTodos.size,countBeforeRetry);
const toolkitRequest=await request(invitePath,"employee","POST",{revision:toolkit.revision});
assert.equal(toolkitRequest.status,"pending");
assert.equal((await sendToolkitTestInvite(env,"普通员工")).status,409);
await processDingTalkTodos(todoEnv);
assert.equal(toolkitTodo.done,true);
const reviewTodos=[...externalTodos.values()].filter(task=>
  new URL(new URL(task.detailUrl.appUrl).searchParams.get("url")).searchParams.get("approval")===String(toolkitRequest.id));
assert.deepEqual(reviewTodos.flatMap(task=>task.executorIds).sort(),["union-admin","union-reviewer"]);
for (const task of reviewTodos) assert.equal(task.subject,"普通员工的物品申请待确认");
const reviewTodo=reviewTodos[0];
assert.equal(new URL(new URL(reviewTodo.detailUrl.pcUrl).searchParams.get("url")).searchParams.get("approval"),String(toolkitRequest.id));
await request("/api/desktop-claims/review","reviewer","POST",{id:toolkitRequest.id,action:"reject",note:"待办关闭验证"});
await processDingTalkTodos(todoEnv);
assert.ok(reviewTodos.every(task=>task.done));
globalThis.fetch=fetchBeforeTodos;
const pairedRows=["行政办公室","行政仓库"].map((warehouseName,index)=>({
  ...branchCreate,warehouseName,name:"同名跨仓验证",stock:10+index
}));
assert.deepEqual((await branchImport(pairedRows,true)).issues,[]);
await branchImport(pairedRows);
const pairedItems=sqlite.prepare("SELECT id,warehouse_id FROM items WHERE name='同名跨仓验证' ORDER BY warehouse_id").all();
assert.equal(pairedItems.length,2);
for (const item of pairedItems) assert.equal(balance(item.warehouse_id,item.id).quantity,9+item.warehouse_id);
await branchImport([pairedRows[0],pairedRows[0]],false,400);
await branchImport(pairedRows,false,409);
const updateBranch={...pairedRows[1],expectedItemId:pairedItems[1].id,expectedWarehouseStock:11,stock:0};
await branchImport([updateBranch]);
assert.equal(balance(1,pairedItems[0].id).quantity,10);
assert.equal(balance(2,pairedItems[1].id).quantity,0);
const catalogChange=body=>request("/api/catalog","admin","POST",body);
const qrFor=code=>sqlite.prepare("SELECT * FROM claim_qrs WHERE code=?").get(code);
const noQr={action:"createCategory",name:"仅库存分类",code:"no-qr",warehouseId:2,employeeVisible:true,generateClaimQr:false};
await catalogChange(noQr);
const categoryOnly=(await request("/api/bootstrap","admin")).categories.find(row=>row.code==="wh2-no-qr");
assert.equal(categoryOnly.generate_claim_qr,0);
assert.equal(qrFor(categoryOnly.code),undefined);
await request("/api/claim-qrs?code=wh2-no-qr","employee","GET",undefined,410);
await request("/api/claim-qrs","admin","POST",{action:"delete",code:categoryOnly.code},404);
const updateOnly={action:"updateCategory",id:categoryOnly.id,name:"改名不生码",warehouseId:2,employeeVisible:true};
await catalogChange(updateOnly);
assert.equal(qrFor(categoryOnly.code),undefined);
await catalogChange({...updateOnly,generateClaimQr:true});
assert.equal(qrFor(categoryOnly.code).warehouse_id,2);
assert.equal((await request("/api/claim-qrs?code=wh2-no-qr","employee")).qr.name,updateOnly.name);
await request("/api/claim-qrs","admin","POST",{action:"delete",code:categoryOnly.code});
await catalogChange({...updateOnly,name:"保留删除状态",generateClaimQr:true});
assert.equal(qrFor(categoryOnly.code).deleted,1);
await catalogChange({...noQr,name:"同时生码",code:"with-qr",generateClaimQr:true,employeeVisible:false});
assert.equal(qrFor("wh2-with-qr").warehouse_id,2);
await request("/api/claim-qrs?code=wh2-with-qr","employee","GET",undefined,410);
await catalogChange({action:"createCategory",name:"兼容旧版",code:"legacy-category",warehouseId:1});
assert.equal(qrFor("legacy-category").warehouse_id,1);
await request("/api/catalog","admin","POST",{...noQr,generateClaimQr:"false"},400);
sqlite.exec(`INSERT INTO items(id,subcategory_id,name,unit,stock,safety_stock) VALUES
  (9001,1,'可删除样品','件',0,0),(9002,1,'有库存样品','件',4,0),
  (9003,1,'待补货样品','件',0,0),(9004,1,'待确认样品','件',0,0),(9005,1,'库存变化样品','件',0,0);
  INSERT INTO warehouse_stock(warehouse_id,item_id,quantity) VALUES (2,9002,4);
  INSERT INTO replenishments(id,item_id,suggested_quantity,quantity,created_by,target_warehouse_id) VALUES (9003,9003,1,1,'admin',2);
  INSERT INTO desktop_claim_requests(id,user_id,user_name,department_id,department_name,category_code,warehouse_id,lines,status,request_key)
  VALUES (9004,'employee','员工','dep','行政','office',1,'[{"itemId":9004,"quantity":1}]','pending','deletion-guard-fixture');`);
const deletionIds=[9001,9002,9003,9004,9005];
const deletionPath="/api/items/deletion";
await request(deletionPath,"employee","POST",{ids:deletionIds,commit:false},403);
const previewDeletion=await request(deletionPath,"admin","POST",{ids:deletionIds,commit:false});
assert.deepEqual(previewDeletion.rows.filter(row=>row.eligible).map(row=>row.id),[9001,9005]);
assert.deepEqual(previewDeletion.rows[1].stock,[{warehouse_id:2,quantity:4}]);
assert.deepEqual(previewDeletion.rows[2].replenishments,[{id:9003,warehouse_id:2}]);
assert.deepEqual(previewDeletion.rows[3].requests,[9004]);
sqlite.exec("UPDATE items SET stock=2 WHERE id=9005; INSERT INTO warehouse_stock(warehouse_id,item_id,quantity) VALUES (2,9005,2)");
const deleteResult=await request(deletionPath,"admin","POST",{ids:deletionIds,commit:true});
assert.deepEqual(deleteResult.deleted,[9001]);
assert.equal(deleteResult.rows.find(row=>row.id===9005).stock[0].quantity,2);
assert.deepEqual(sqlite.prepare("SELECT id FROM items WHERE id>=9001 AND active=1 ORDER BY id").all().map(row=>row.id),[9002,9003,9004,9005]);
assert.equal(balance(2,9002).quantity,4);
assert.equal(sqlite.prepare("SELECT status FROM desktop_claim_requests WHERE id=9004").get().status,"pending");
await request("/api/items/9002","admin","DELETE",undefined,409);
assert.equal(sqlite.prepare("PRAGMA foreign_key_check").all().length,0);
sqlite.close();
console.log("Business checks passed: migration, pagination, notifications, reservations, bulk review, warehouse stock, history ownership and reporting");
