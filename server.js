const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const apiRoutes = require('./routes/api');

const app = express();
const PORT = process.env.PORT || 3000;

// 部门列表定义
const DEPARTMENTS = [
  '总部一级',
  '总部二级',
  '大区总',
  '快递国家总',
  '货运国家总',
  '中国区货运站长'
];

const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'];

// 数据存储根目录（可通过环境变量 DATA_DIR 自定义，支持挂载持久卷）
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');

/**
 * 自动创建目录结构: data/部门/季度
 */
function initDirectoryStructure() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  DEPARTMENTS.forEach(dept => {
    const deptPath = path.join(DATA_DIR, dept);
    if (!fs.existsSync(deptPath)) {
      fs.mkdirSync(deptPath, { recursive: true });
    }
    QUARTERS.forEach(quarter => {
      const quarterPath = path.join(deptPath, quarter);
      if (!fs.existsSync(quarterPath)) {
        fs.mkdirSync(quarterPath, { recursive: true });
      }
    });
  });

  console.log('✅ 目录结构初始化完成');
}

// 中间件
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 静态文件服务
app.use(express.static(path.join(__dirname, 'public')));

// API 路由 - 注入依赖
app.use('/api', (req, res, next) => {
  req.appLocals = { DEPARTMENTS, QUARTERS, DATA_DIR };
  next();
}, apiRoutes);

// 初始化目录并启动服务器
initDirectoryStructure();

app.listen(PORT, '0.0.0.0', () => {
  const os = require('os');
  const interfaces = os.networkInterfaces();
  console.log(`🚀 绩效承诺书管理网站已启动:`);
  console.log(`   本机访问: http://localhost:${PORT}`);
  // 打印所有局域网IP
  Object.values(interfaces).flat().forEach(iface => {
    if (iface.family === 'IPv4' && !iface.internal) {
      console.log(`   局域网访问: http://${iface.address}:${PORT}`);
    }
  });
  console.log(`📁 数据存储目录: ${DATA_DIR}`);
});
