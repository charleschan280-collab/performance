const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');

// Multer 配置 - 先用临时存储，后续移动到目标目录
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      // 从 URL query 参数获取部门和季度（UTF-8 安全）
      const dept = req.query.dept;
      const quarter = req.query.quarter;
      if (!dept || !quarter) {
        console.error('[UPLOAD] 缺少参数:', { dept, quarter, query: req.query });
        return cb(new Error('缺少部门(dept)或季度(quarter)参数'));
      }
      // 安全检查
      if (!req.appLocals || !req.appLocals.DATA_DIR) {
        console.error('[UPLOAD] req.appLocals 未初始化');
        return cb(new Error('服务器配置错误，请重启服务'));
      }
      const targetDir = path.join(req.appLocals.DATA_DIR, dept, quarter);
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      cb(null, targetDir);
    },
    filename: (req, file, cb) => {
      // 解码中文文件名，保留原始文件名（防止重名加时间戳）
      const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
      const ext = path.extname(originalName);
      const baseName = path.basename(originalName, ext);
      const timestamp = Date.now();
      const safeName = `${baseName}_${timestamp}${ext}`;
      cb(null, safeName);
    }
  }),
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB
  },
  fileFilter: (req, file, cb) => {
    // MIME 类型白名单（宽松匹配，避免浏览器差异导致误拒）
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/bmp',
      'application/zip',
      'application/x-rar-compressed',
      'application/x-7z-compressed',
      'application/octet-stream'  // 某些浏览器对 Office 文件使用此类型
    ];

    // 也检查文件扩展名，防止浏览器传错误 MIME 时误拒
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = [
      '.pdf', '.doc', '.docx', '.xls', '.xlsx',
      '.ppt', '.pptx', '.jpg', '.jpeg', '.png',
      '.gif', '.bmp', '.zip', '.rar', '.7z', '.txt'
    ];

    if (allowedTypes.includes(file.mimetype) || allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`不支持的文件类型: ${file.mimetype} (${ext})`));
    }
  }
});

/**
 * GET /api/departments
 * 获取所有部门及其季度文件夹的文件统计
 */
router.get('/departments', (req, res) => {
  const { DEPARTMENTS, QUARTERS, DATA_DIR } = req.appLocals;
  const departments = DEPARTMENTS.map(dept => {
    const quarters = QUARTERS.map(q => {
      const dirPath = path.join(DATA_DIR, dept, q);
      let fileCount = 0;
      if (fs.existsSync(dirPath)) {
        fileCount = fs.readdirSync(dirPath).filter(f => {
          const stat = fs.statSync(path.join(dirPath, f));
          return stat.isFile();
        }).length;
      }
      return { name: q, fileCount };
    });
    const totalFiles = quarters.reduce((sum, q) => sum + q.fileCount, 0);
    return { name: dept, quarters, totalFiles };
  });
  res.json({ success: true, data: departments });
});

/**
 * GET /api/files?dept=xxx&quarter=Q1
 * 获取指定部门和季度的文件列表
 */
router.get('/files', (req, res) => {
  const { dept, quarter } = req.query;
  const { DATA_DIR } = req.appLocals;

  if (!dept || !quarter) {
    return res.status(400).json({ success: false, message: '缺少部门(dept)或季度(quarter)参数' });
  }

  const dirPath = path.join(DATA_DIR, dept, quarter);
  if (!fs.existsSync(dirPath)) {
    return res.json({ success: true, data: [] });
  }

  try {
    const files = fs.readdirSync(dirPath)
      .filter(f => {
        const stat = fs.statSync(path.join(dirPath, f));
        return stat.isFile();
      })
      .map(f => {
        const filePath = path.join(dirPath, f);
        const stat = fs.statSync(filePath);

        // 从文件名中提取原始名称（去掉时间戳）
        let displayName = f;
        const match = f.match(/^(.+)_(\d{13})(\.[^.]+)$/);
        if (match) {
          displayName = match[1] + match[3];
        }

        const sizeMap = ['B', 'KB', 'MB', 'GB'];
        let sizeIndex = 0;
        let fileSize = stat.size;
        while (fileSize >= 1024 && sizeIndex < sizeMap.length - 1) {
          fileSize /= 1024;
          sizeIndex++;
        }

        return {
          filename: f,
          displayName,
          size: fileSize.toFixed(2) + ' ' + sizeMap[sizeIndex],
          sizeBytes: stat.size,
          uploadDate: stat.mtime.toISOString().split('T')[0],
          uploadTime: stat.mtime.toLocaleString('zh-CN')
        };
      })
      .sort((a, b) => b.sizeBytes - a.sizeBytes); // 最新上传在前（按文件修改时间）

    res.json({ success: true, data: files });
  } catch (err) {
    res.status(500).json({ success: false, message: '读取文件列表失败: ' + err.message });
  }
});

/**
 * POST /api/upload
 * 上传文件到指定部门和季度
 */
router.post('/upload', (req, res, next) => {
  console.log('[UPLOAD] 收到上传请求, body:', req.body);
  upload.single('file')(req, res, (err) => {
    if (err) {
      console.error('[UPLOAD] 错误:', err.message);
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ success: false, message: '文件大小超过限制（最大50MB）' });
        }
        return res.status(400).json({ success: false, message: `上传错误: ${err.message}` });
      }
      return res.status(400).json({ success: false, message: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: '未选择文件' });
    }

    const displayName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    console.log('[UPLOAD] 成功:', displayName, '->', req.file.filename);

    res.json({
      success: true,
      message: '文件上传成功',
      data: {
        filename: req.file.filename,
        displayName: displayName,
        dept: req.query.dept,
        quarter: req.query.quarter
      }
    });
  });
});

/**
 * GET /api/download/:dept/:quarter/:filename
 * 下载指定文件
 */
router.get('/download/:dept/:quarter/:filename', (req, res) => {
  const { dept, quarter, filename } = req.params;
  const { DATA_DIR } = req.appLocals;

  const filePath = path.join(DATA_DIR, dept, quarter, filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ success: false, message: '文件不存在' });
  }

  // 从存储文件名还原显示名称
  let downloadName = filename;
  const match = filename.match(/^(.+)_(\d{13})(\.[^.]+)$/);
  if (match) {
    downloadName = match[1] + match[3];
  }

  res.download(filePath, downloadName);
});

/**
 * DELETE /api/files/:dept/:quarter/:filename
 * 删除指定文件
 */
router.delete('/files/:dept/:quarter/:filename', (req, res) => {
  const { dept, quarter, filename } = req.params;
  const { DATA_DIR } = req.appLocals;

  const filePath = path.join(DATA_DIR, dept, quarter, filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ success: false, message: '文件不存在' });
  }

  try {
    fs.unlinkSync(filePath);
    res.json({ success: true, message: '文件删除成功' });
  } catch (err) {
    res.status(500).json({ success: false, message: '删除文件失败: ' + err.message });
  }
});

module.exports = router;
