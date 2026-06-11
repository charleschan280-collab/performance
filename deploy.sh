#!/bin/bash
# ============================================
# 绩效承诺书管理系统 - 一键部署脚本
# 适用于: Ubuntu 20.04+/CentOS 8+/Debian 11+
# 使用: chmod +x deploy.sh && sudo ./deploy.sh
# ============================================

set -e

APP_DIR="/opt/performance"
APP_PORT="${APP_PORT:-3000}"
NODE_VERSION="18"

echo "========================================="
echo "  绩效承诺书管理系统 - 云服务器部署"
echo "========================================="

# 1. 基础环境检查
echo "[1/6] 检查 Node.js 环境..."
if ! command -v node &> /dev/null; then
    echo "正在安装 Node.js ${NODE_VERSION}..."
    curl -fsSL https://deb.nodesource.com/setup_${NODE_VERSION}.x | sudo -E bash -
    apt-get install -y nodejs
fi
echo "  Node.js $(node -v) ✓"

# 2. 安装 PM2（进程守护）
echo "[2/6] 安装 PM2..."
if ! command -v pm2 &> /dev/null; then
    npm install -g pm2
fi
echo "  PM2 $(pm2 -v) ✓"

# 3. 创建应用目录
echo "[3/6] 创建应用目录..."
mkdir -p ${APP_DIR}/data
mkdir -p ${APP_DIR}/logs
echo "  ${APP_DIR} ✓"

# 4. 复制文件（假设脚本在项目根目录运行）
echo "[4/6] 部署代码..."
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cp -r ${SCRIPT_DIR}/server.js ${APP_DIR}/
cp -r ${SCRIPT_DIR}/package.json ${APP_DIR}/
cp -r ${SCRIPT_DIR}/package-lock.json ${APP_DIR}/ 2>/dev/null || true
cp -r ${SCRIPT_DIR}/routes ${APP_DIR}/
cp -r ${SCRIPT_DIR}/public ${APP_DIR}/
cp ${SCRIPT_DIR}/ecosystem.config.js ${APP_DIR}/ 2>/dev/null || true
echo "  代码已复制 ✓"

# 5. 安装依赖
echo "[5/6] 安装依赖..."
cd ${APP_DIR}
npm ci --only=production 2>/dev/null || npm install --production
echo "  依赖安装完成 ✓"

# 6. 启动服务
echo "[6/6] 启动服务..."
# 先停掉旧进程
pm2 delete performance 2>/dev/null || true
# 使用 PM2 启动
pm2 start ecosystem.config.js
pm2 save
pm2 startup systemd -u root --hp /root 2>/dev/null || true
echo "  服务已启动 ✓"

echo ""
echo "========================================="
echo "  ✅ 部署完成！"
echo "========================================="
echo ""
echo "  本机访问: http://localhost:${APP_PORT}"
echo "  外网访问: http://$(curl -s ifconfig.me 2>/dev/null || echo 'YOUR_SERVER_IP'):${APP_PORT}"
echo ""
echo "  常用命令:"
echo "    pm2 status          # 查看运行状态"
echo "    pm2 logs performance # 查看日志"
echo "    pm2 restart performance # 重启服务"
echo "    pm2 stop performance    # 停止服务"
echo ""
echo "  ⚠️  请确保云服务器安全组已开放 ${APP_PORT} 端口"
echo "========================================="
