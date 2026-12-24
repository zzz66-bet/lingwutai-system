# 领物台系统

钉钉企业内部物品申领、库存、仓库调拨和入库管理应用。

## 本地开发

```powershell
npm install
npm run preview:regions
```

打开 `http://127.0.0.1:4566/` 进入本地多地区预览。地区预览使用独立演示数据，不连接正式数据库。

## 正式运行

复制 `.env.example` 为 `.env`，填写部署环境自己的钉钉凭据、会话密钥、数据库路径和公开地址，再运行：

```powershell
npm start
```

默认监听端口为 `26667`。正式数据库、凭据、员工信息和企业库存需要由部署环境提供，本仓库不包含这些内容。

## 校验

```powershell
npm test
node --no-warnings scripts/check-regional-production.mjs
node --no-warnings scripts/check-regional-preview.mjs
```
