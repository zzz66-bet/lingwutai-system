import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";

const socket=createServer();
socket.listen(0,"127.0.0.1");
await once(socket,"listening");
const port=socket.address().port;
await new Promise(resolve=>socket.close(resolve));
const base="http://127.0.0.1:"+port;
const server=spawn(process.execPath,["--no-warnings","scripts/regional-preview.mjs"],{
  // This suite exercises the legacy individual invitations, not the proxy-only default.
  env:{...process.env,REGIONAL_PREVIEW_PORT:String(port),REGIONAL_PREVIEW_LEGACY_TOOLKIT:"1"},stdio:["ignore","pipe","inherit"],
});
const ready=Promise.race([once(server.stdout,"data"),once(server,"exit").then(()=>{throw new Error("预览服务提前退出");})]);

async function login(account) {
  const response=await fetch(base+"/__regional/sign-in",{
    method:"POST",body:new URLSearchParams({account}),redirect:"manual",
  });
  assert.equal(response.status,303);
  return response.headers.get("set-cookie").split(";")[0];
}

async function call(cookie,path,body,status=200) {
  const response=await fetch(base+path,{headers:{cookie,"content-type":"application/json"},
    ...(body?{method:"POST",body:JSON.stringify(body)}:{})});
  const result=await response.json();
  assert.equal(response.status,status,path+" "+JSON.stringify(result));
  return result;
}

async function stock(cookie,region) {
  const snapshot=await call(cookie,"/api/bootstrap?region="+region);
  return snapshot.inventoryWarehouseBalances.find(row=>row.warehouse_id===1&&row.item_id===1).quantity;
}

try {
  await ready;
  const [owner,xm,cd,employee,newcomer,bj,bjEmployee]=await Promise.all(
    ["owner","xm-admin","cd-admin","xm-employee","cd-new","bj-admin","bj-employee"].map(login));
  const ownerSession=await call(owner,"/api/session?region=chengdu");
  assert.deepEqual(ownerSession.regional.choices.map(region=>region.id),["xiamen","chengdu","beijing"]);
  await call(cd,"/api/bootstrap?region=xiamen",null,403);
  await call(xm,"/api/member-access?region=chengdu",null,403);
  const members=await call(cd,"/api/member-access?region=chengdu");
  assert.ok(members.rows.every(row=>!row.user_id.startsWith("xm-")));
  assert.deepEqual([await stock(xm,"xiamen"),await stock(cd,"chengdu")],[18,7]);
  const qr=await call(employee,"/api/claim-qrs?region=chengdu&pickup=office&code=office");
  assert.equal(qr.qr.warehouse_id,1);
  await call(employee,"/api/claim-qrs?region=chengdu&pickup=office&code=gift",null,403);
  const visiting=await call(employee,"/api/bootstrap?region=chengdu&pickup=office");
  assert.ok(visiting.inventory.every(item=>item.category_code==="office"));
  const order=await call(employee,"/api/claims/category?region=chengdu&pickup=office",{
    qrCode:"office",warehouseId:1,requestKey:"cross-region-test",lines:[{itemId:1,quantity:2}],
  });
  assert.equal(await stock(cd,"chengdu"),7);
  const notices=await call(cd,"/__regional/inbox?region=chengdu");
  assert.ok(notices.some(notice=>notice.id===order.id &&
    new URL(new URL(notice.appLink).searchParams.get("url")).searchParams.get("region")==="chengdu"));
  assert.equal((await call(xm,"/__regional/inbox?region=xiamen")).length,0);
  await call(xm,"/api/desktop-claims/review?region=chengdu",{id:order.id,action:"approve"},403);
  await call(cd,"/api/desktop-claims/review?region=chengdu",{id:order.id,action:"approve"});
  assert.deepEqual([await stock(xm,"xiamen"),await stock(cd,"chengdu")],[18,5]);
  await call(owner,"/api/member-access?region=xiamen",{userId:"cd-admin",permissions:["claims"],notifyReview:false});
  assert.deepEqual((await call(cd,"/api/session?region=xiamen")).user.permissions,["claims"]);
  assert.equal((await call(cd,"/api/session?region=chengdu")).user.permissions.length,4);
  await call(cd,"/api/member-access?region=xiamen",null,403);
  await call(cd,"/api/desktop-claims?region=xiamen",{warehouseId:1,categoryCode:"office"},403);
  const [unknown,addressNew]=await Promise.all(["no-address-new","address-new"].map(login));
  const cdKitPath="/api/onboarding-kit?region=chengdu";
  const bjKitPath="/api/onboarding-kit?region=beijing";
  const cdInvitePath="/api/onboarding-invites?region=chengdu";
  const xmInvitePath="/api/onboarding-invites?region=xiamen";
  const bjInvitePath="/api/onboarding-invites?region=beijing";
  const xiamenAuto=(await call(xm,xmInvitePath)).rows.find(row=>row.user_id==="xm-new");
  assert.equal(xiamenAuto.status,"sent");
  assert.equal(xiamenAuto.todo_status,"created");
  await call(xm,xmInvitePath,{userId:"xm-new"},409);
  assert.equal((await call(xm,xmInvitePath)).rows.find(row=>row.user_id==="xm-new").previewUrl,xiamenAuto.previewUrl);
  const originalCdKit=await call(cd,cdKitPath);
  assert.equal(originalCdKit.configured,false);
  assert.equal(originalCdKit.autoPush,false);
  await call(newcomer,cdKitPath,{autoPush:true},403);
  await call(cd,cdKitPath,{autoPush:true});
  assert.equal((await call(cd,cdInvitePath)).rows.find(row=>row.user_id==="cd-new").status,null);
  await call(cd,cdKitPath,{autoPush:false});
  const saveKit=async (cookie,path,kit,changes={})=>call(cookie,path,{
    enabled:true,name:kit.qr.name,warehouseId:kit.warehouse.id,itemIds:kit.qr.itemIds,itemQuantities:kit.qr.itemQuantities,...changes,
  });
  await saveKit(cd,cdKitPath,originalCdKit);
  await call(xm,bjKitPath,null,403);
  const originalBjKit=await call(bj,bjKitPath);
  await saveKit(bj,bjKitPath,originalBjKit);
  const bjRoster=await call(bj,"/api/onboarding-invites?region=beijing");
  assert.ok(bjRoster.rows.some(row=>row.user_id==="address-new" && row.office.source==="address" && row.pushable));
  const xmRoster=await call(xm,"/api/onboarding-invites?region=xiamen");
  assert.ok(!xmRoster.rows.some(row=>row.user_id==="address-new" || row.user_id==="no-address-new"));
  await call(xm,"/api/onboarding-invites?region=xiamen",{userId:"address-new"},409);
  await call(xm,"/api/onboarding-invites?region=xiamen",{userId:"no-address-new"},409);
  const unassigned=(await call(owner,"/api/onboarding-invites?region=xiamen")).rows.find(row=>row.user_id==="no-address-new");
  assert.equal(unassigned.office.region,null);
  assert.equal(unassigned.pushable,false);
  await call(xm,"/api/onboarding-kit?region=xiamen",{userId:"no-address-new",assignment:"chengdu"},403);
  await call(owner,"/api/onboarding-kit?region=xiamen",{userId:"no-address-new",assignment:"chengdu"});
  assert.ok((await call(cd,"/api/onboarding-invites?region=chengdu")).rows.some(row=>row.user_id==="no-address-new" && row.office.source==="manual"));
  await call(owner,"/api/onboarding-kit?region=xiamen",{userId:"no-address-new",assignment:null});
  await call(bj,"/api/onboarding-invites?region=beijing",{userId:"address-new"});
  const addressInvite=new URL((await call(bj,"/api/onboarding-invites?region=beijing")).rows.find(row=>row.user_id==="address-new").previewUrl);
  const addressInvitePath="/api/onboarding-claim?region=beijing&code="+addressInvite.searchParams.get("invite");
  await call(newcomer,addressInvitePath,null,404);
  assert.ok((await call(addressNew,addressInvitePath)).items.some(row=>row.sku==="OFF-LANYARD" || row.name==="工牌挂绳"));
  const unavailable=await call(unknown,"/api/desktop-claims?region=xiamen&category=welcome-kit",null,409);
  assert.equal(unavailable.error,"KIT_REGION_MISMATCH");
  await call(cd,cdKitPath,{autoPush:true});
  const roster=await call(cd,cdInvitePath);
  assert.equal(roster.rows.find(row=>row.user_id==="cd-new").status,"sent");
  assert.equal(roster.rows.find(row=>row.user_id==="cd-new").todo_status,"created");
  const invite=new URL(roster.rows.find(row=>row.user_id==="cd-new").previewUrl);
  assert.equal(invite.searchParams.get("region"),"chengdu");
  const inviteApi="/api/onboarding-claim?region=chengdu&code="+invite.searchParams.get("invite");
  const kit=await call(newcomer,inviteApi);
  assert.equal(kit.items.find(item=>item.id===1).quantity,2);
  assert.equal(await stock(cd,"chengdu"),5);
  await saveKit(cd,cdKitPath,originalCdKit,{itemQuantities:{...originalCdKit.qr.itemQuantities,1:3}});
  assert.equal((await call(newcomer,inviteApi,{revision:kit.revision},409)).error,"KIT_CHANGED");
  const updatedKit=await call(newcomer,inviteApi);
  const kitOrder=await call(newcomer,inviteApi,{revision:updatedKit.revision});
  assert.ok(!(await call(cd,cdInvitePath)).rows.some(row=>row.user_id==="cd-new"));
  assert.equal((await call(cd,"/__regional/inbox?region=chengdu")).find(row=>row.id===kitOrder.id).todoStatus,"created");
  assert.equal(await stock(cd,"chengdu"),5);
  await saveKit(cd,cdKitPath,originalCdKit,{enabled:false});
  await call(cd,"/api/desktop-claims/review?region=chengdu",{id:kitOrder.id,action:"approve"});
  assert.ok(!(await call(cd,cdInvitePath)).rows.some(row=>row.user_id==="cd-new"));
  assert.equal((await call(cd,"/__regional/inbox?region=chengdu")).find(row=>row.id===kitOrder.id).todoStatus,"completed");
  assert.equal(await stock(cd,"chengdu"),2);
  assert.equal((await call(cd,cdKitPath)).history.find(row=>row.id===kitOrder.id).lines.find(row=>row.itemId===1).quantity,3);
  await call(owner,"/api/member-access?region=xiamen",{userId:"cd-new",permissions:["inventory"],notifyReview:false});
  const redeemed=await call(newcomer,"/api/claim-qrs?region=xiamen&code=welcome-kit",null,409);
  assert.equal(redeemed.error,"KIT_ALREADY_CLAIMED");
  const onsite="/api/claims/custom-qr?region=beijing&pickup=welcome-kit";
  const qrKit=await call(unknown,"/api/claim-qrs?region=beijing&pickup=welcome-kit&code=welcome-kit");
  const qrLines=qrKit.qr.itemIds.map(itemId=>({itemId,quantity:qrKit.qr.itemQuantities[itemId]}));
  await call(unknown,onsite,{qrCode:"welcome-kit",warehouseId:1,requestKey:"unknown-qr-invalid",lines:qrLines.slice(1)},400);
  const onsiteOrder=await call(unknown,onsite,{qrCode:"welcome-kit",warehouseId:1,requestKey:"unknown-qr-valid",lines:qrLines});
  assert.ok(!(await call(owner,xmInvitePath)).rows.some(row=>row.user_id==="no-address-new"));
  await call(owner,"/api/onboarding-kit?region=xiamen",{userId:"no-address-new",assignment:"beijing"});
  await call(bj,bjKitPath,{autoPush:true});
  assert.ok(!(await call(bj,bjInvitePath)).rows.some(row=>row.user_id==="no-address-new"));
  assert.equal((await call(bj,bjInvitePath)).rows.find(row=>row.user_id==="bj-new").status,"sent");
  await call(owner,"/api/onboarding-kit?region=xiamen",{userId:"no-address-new",assignment:null});
  await call(unknown,"/api/claim-qrs?region=xiamen&code=welcome-kit",null,409);
  await call(bj,"/api/desktop-claims/review?region=beijing",{id:onsiteOrder.id,action:"reject",note:"演示撤销"});
  await call(owner,"/api/onboarding-kit?region=xiamen",{userId:"no-address-new",assignment:"beijing"});
  assert.ok(!(await call(bj,bjInvitePath)).rows.some(row=>row.user_id==="no-address-new"));
  assert.equal((await call(bj,bjInvitePath,{userId:"no-address-new"},409)).error,"KIT_HISTORY_EXISTS");
  const beijingSession=await call(bjEmployee,"/api/session");
  assert.equal(beijingSession.regional.home,"beijing");
  assert.equal(beijingSession.user.role,"employee");
  const beijingInventory=await call(bj,"/api/bootstrap?region=beijing");
  assert.deepEqual(beijingInventory.warehouses.map(warehouse=>warehouse.name),["行政办公室"]);
  assert.equal(await stock(bj,"beijing"),12);
  const beijingMembers=await call(bj,"/api/member-access?region=beijing");
  assert.deepEqual(beijingMembers.rows.map(member=>member.user_id).sort(),["bj-admin","bj-employee","bj-new","owner"]);
  for (const other of ["xiamen","chengdu"]) {
    await call(bj,"/api/bootstrap?region="+other,null,403);
  }
  await call(bjEmployee,"/api/desktop-claims?region=chengdu",{warehouseId:1,categoryCode:"office"},403);
  const beijingOrder=await call(employee,"/api/claims/category?region=beijing&pickup=office",{
    qrCode:"office",warehouseId:1,requestKey:"visit-beijing-test",lines:[{itemId:1,quantity:2}],
  });
  assert.equal(await stock(bj,"beijing"),12);
  const history=await call(employee,"/api/desktop-claims?scope=mine&region=beijing");
  assert.deepEqual(history.rows.map(row=>row.id),[beijingOrder.id]);
  const historyRegions=await call(employee,"/__regional/history-regions?region=xiamen");
  assert.ok(historyRegions.some(region=>region.id==="beijing"));
  await call(employee,"/api/desktop-claims?region=beijing",null,403);
  const withdrawn=await call(employee,"/api/claims/category?region=beijing&pickup=office",{
    qrCode:"office",warehouseId:1,requestKey:"withdraw-beijing-demo",lines:[{itemId:1,quantity:1}],
  });
  await call(bjEmployee,"/api/desktop-claims/review?region=beijing",{id:withdrawn.id,action:"withdraw"},409);
  await call(employee,"/api/desktop-claims/review?region=beijing",{id:withdrawn.id,action:"withdraw"});
  const withdrawnBalance=(await call(bj,"/api/bootstrap?region=beijing")).inventoryWarehouseBalances.find(
    row=>row.item_id===1&&row.warehouse_id===1);
  assert.equal(withdrawnBalance.held,2);
  for (const outsider of [xm,cd]) {
    await call(outsider,"/__regional/inbox?region=beijing",null,403);
    await call(outsider,"/api/desktop-claims/review?region=beijing",{id:beijingOrder.id,action:"approve"},403);
  }
  const beijingNotices=await call(bj,"/__regional/inbox?region=beijing");
  assert.equal(beijingNotices.length,3);
  assert.ok(beijingNotices.every(notice=>notice.userIds.join()==="bj-admin"));
  const noticeUrl=new URL(new URL(beijingNotices.find(notice=>notice.id===beijingOrder.id).appLink).searchParams.get("url"));
  assert.equal(noticeUrl.searchParams.get("region"),"beijing");
  assert.equal(noticeUrl.searchParams.get("approval"),String(beijingOrder.id));
  const before=[await stock(xm,"xiamen"),await stock(cd,"chengdu")];
  await call(bj,"/api/desktop-claims/review?region=beijing",{id:beijingOrder.id,action:"approve"});
  const completed=await call(employee,"/api/claims?scope=mine&region=beijing");
  assert.equal(completed.total,1);
  assert.equal(await stock(bj,"beijing"),10);
  assert.deepEqual([await stock(xm,"xiamen"),await stock(cd,"chengdu")],before);
  await call(bj,"/api/warehouses?region=beijing",{name:"行政仓库",address:"北京储存区（测试）"});
  const expanded=await call(bj,"/api/bootstrap?region=beijing");
  assert.deepEqual(expanded.warehouses.map(warehouse=>warehouse.name),["行政办公室","行政仓库"]);
  assert.equal(await stock(bj,"beijing"),10);
  await call(owner,"/api/member-access?region=beijing",{userId:"bj-admin",permissions:["inventory"],notifyReview:false});
  await call(bj,"/__regional/inbox?region=beijing",null,403);
  const rejected=await call(bjEmployee,"/api/desktop-claims?region=beijing",{
    categoryCode:"office",warehouseId:1,requestKey:"missing-reviewer-demo",lines:[{itemId:1,quantity:1}],
  },409);
  assert.equal(rejected.error,"NO_REGION_REVIEWER");
  const balanceAfterRejection=(await call(bj,"/api/bootstrap?region=beijing")).inventoryWarehouseBalances.find(
    row=>row.item_id===1&&row.warehouse_id===1);
  assert.deepEqual([balanceAfterRejection.quantity,balanceAfterRejection.held],[10,0]);
  console.log("三地库存、权限、现场扫码、审批路由和工具包限领通过");
} finally {
  server.kill();
}
