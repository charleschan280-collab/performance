# 绩效承诺书管理系统 - Zeabur 部署指南

> 当前选择：**Zeabur** — 国内团队开发，中文界面，GitHub 连接自动部署

## 🚀 Zeabur 部署步骤（5 分钟上线）

### Step 1：创建 GitHub 仓库

```bash
cd Desktop/performance

# 1. 先去 github.com 新建一个仓库（比如叫 performance）
# 2. 然后关联并推送代码：
git remote add origin https://github.com/你的用户名/performance.git
git branch -M main
git add -A
git commit -m "feat: 绩效承诺书管理系统"
git push -u origin main
```

### Step 2：Zeabur 连接部署

1. 打开 [zeabur.com](https://zeabur.com)，用 GitHub 登录
2. 点击 **新建项目** → **从 GitHub 部署**
3. 授权并选择刚创建的 `performance` 仓库
4. Zeabur 自动识别为 **Node.js** 项目
5. 点击 **部署**

### Step 3：配置端口

部署后进入服务设置 → 确认端口为 `3000`

### Step 4：添加持久存储（重要！）

文件上传后需要持久保存，添加 Zeabur 存储卷：

1. 在服务详情页 → **存储** → **添加存储**
2. 挂载路径填写：`/app/data`
3. 容量：1GB（够存几百个承诺书文件）

### Step 5：访问

部署完成后 Zeabur 自动分配域名：
> `https://performance.zeabur.app`

---

## ⚙️ 环境变量（可选）

在 Zeabur 服务设置 → 环境变量中可配置：

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `PORT` | 服务端口 | `3000` |
| `DATA_DIR` | 文件存储路径 | `/app/data` |

---

## 🔄 更新代码

每次修改代码后：

```bash
git add -A && git commit -m "update" && git push
```

Zeabur 检测到 GitHub 有新提交 → 自动重新部署，约 1-2 分钟完成。

---

## 📊 其他部署方案对比

| 方案 | 费用 | 难度 | 国内访问 | 持久存储 | 适合场景 |
|------|------|------|----------|----------|----------|
| **⑥ Zeabur ✅ 已选** | $5/月 | ⭐ | ✅ 快 | ✅ | 国内团队，中文界面 |
| ① 阿里云/腾讯云 VPS | ¥49-58/月 | ⭐⭐ | ✅ 快 | ✅ | 正式使用 |
| ② Railway | $0-5/月 | ⭐ | ⚠️ 一般 | ✅ Volume | 快速上线 |
| ③ Fly.io | $0-3/月 | ⭐⭐ | ⚠️ 一般 | ✅ Volume | 开发者友好 |
| ④ Sealos | ¥29/月起 | ⭐ | ✅ 快 | ✅ 自动 | 国内 K8s |
| ⑤ Docker 自托管 | 免费 | ⭐⭐⭐ | 局域网 | ✅ | 公司内网 |

---

## 🐳 其他部署方式已就绪

| 文件 | 用途 |
|------|------|
| `Dockerfile` | Docker 容器部署 |
| `deploy.sh` | VPS 一键部署脚本 |
| `ecosystem.config.js` | PM2 进程管理 |
| `nginx.conf` | 反向代理 + HTTPS 模板 |
