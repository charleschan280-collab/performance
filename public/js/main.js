/**
 * 绩效承诺书管理系统 - 前端逻辑
 */

// ============ 状态管理 ============
const state = {
  currentDept: '',
  currentQuarter: 'Q1',
  departments: [],
  files: [],
  deleteTarget: null
};

// ============ DOM 引用 ============
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const deptNav = $('#deptNav');
const quarterButtons = $$('.quarter-btn');
const breadcrumbDept = $('.breadcrumb-dept');
const breadcrumbQuarter = $('.breadcrumb-quarter');
const fileTableBody = $('#fileTableBody');
const fileCount = $('#fileCount');
const emptyState = $('#emptyState');
const uploadArea = $('#uploadArea');
const fileInput = $('#fileInput');
const uploadBtn = $('#uploadBtn');
const uploadProgress = $('#uploadProgress');
const progressFill = $('#progressFill');
const progressText = $('#progressText');
const uploadQueue = $('#uploadQueue');
const queueSummary = $('#queueSummary');
const queueList = $('#queueList');
const deleteModal = $('#deleteModal');
const deleteFileName = $('#deleteFileName');
const currentYearEl = $('#currentYear');
const toast = $('#toast');
const toastIcon = $('#toastIcon');
const toastMessage = $('#toastMessage');

// ============ 初始化 ============
async function init() {
  currentYearEl.textContent = new Date().getFullYear();

  // 设置默认季度（根据当前月份）
  const month = new Date().getMonth() + 1;
  const defaultQuarter = 'Q' + Math.ceil(month / 3);
  setActiveQuarter(defaultQuarter);

  await loadDepartments();

  // 默认选中第一个部门
  if (state.departments.length > 0) {
    selectDepartment(state.departments[0].name);
  }

  bindEvents();
}

// ============ API 调用 ============
async function fetchAPI(url, options = {}) {
  try {
    const response = await fetch(url, options);
    const data = await response.json();
    if (!data.success) {
      throw new Error(data.message || '请求失败');
    }
    return data;
  } catch (err) {
    showToast(err.message, 'error');
    throw err;
  }
}

async function loadDepartments() {
  const data = await fetchAPI('/api/departments');
  state.departments = data.data;
  renderDepartments();
}

async function loadFiles() {
  if (!state.currentDept) return;

  const data = await fetchAPI(
    `/api/files?dept=${encodeURIComponent(state.currentDept)}&quarter=${encodeURIComponent(state.currentQuarter)}`
  );
  state.files = data.data;
  renderFiles();
}

/**
 * 批量上传文件（逐个串行上传，实时更新队列状态）
 */
async function uploadFiles(files) {
  if (files.length === 0) return;

  if (!state.currentDept) {
    showToast('请先在左侧选择部门', 'error');
    return;
  }

  const maxSize = 50 * 1024 * 1024; // 50MB
  const fileArray = Array.from(files);

  // 校验
  const oversized = fileArray.filter(f => f.size > maxSize);
  if (oversized.length > 0) {
    showToast(`${oversized.length} 个文件超过 50MB 限制，已跳过`, 'error');
  }

  const validFiles = fileArray.filter(f => f.size <= maxSize);
  if (validFiles.length === 0) return;

  // 显示队列面板
  uploadQueue.style.display = 'block';
  uploadProgress.style.display = 'none';

  // 渲染队列
  let completed = 0;
  let failed = 0;

  function updateSummary() {
    const total = validFiles.length;
    queueSummary.textContent = `${completed + failed}/${total}`;
  }

  function renderQueueItem(file, index) {
    const size = file.size < 1024 * 1024
      ? (file.size / 1024).toFixed(0) + ' KB'
      : (file.size / 1024 / 1024).toFixed(1) + ' MB';
    const personName = extractName(file.name);
    const label = personName ? ` [${personName}]` : '';
    return `
      <div class="queue-item" id="queueItem${index}">
        <span class="queue-item-icon">📄</span>
        <span class="queue-item-name" title="${file.name}">${file.name}${label}</span>
        <span class="queue-item-size">${size}</span>
        <span class="queue-item-status pending" id="queueStatus${index}">等待</span>
      </div>`;
  }

  queueList.innerHTML = validFiles.map((f, i) => renderQueueItem(f, i)).join('');
  updateSummary();

  // 逐个上传（先检查同名替换）
  const url = `/api/upload?dept=${encodeURIComponent(state.currentDept)}&quarter=${encodeURIComponent(state.currentQuarter)}`;
  let replaced = 0;
  // 先加载最新的文件列表（确保检测到最新的同名文件）
  await loadFiles();

  for (let i = 0; i < validFiles.length; i++) {
    const file = validFiles[i];
    const statusEl = document.getElementById(`queueStatus${i}`);
    const itemEl = document.getElementById(`queueItem${i}`);
    const personName = extractName(file.name);

    // --- 自动替换：检测同名旧文件 ---
    const existing = findExistingFileByPerson(personName);
    if (existing) {
      statusEl.textContent = '替换中';
      statusEl.className = 'queue-item-status uploading';
      try {
        await fetchAPI(
          `/api/files/${encodeURIComponent(state.currentDept)}/${encodeURIComponent(state.currentQuarter)}/${encodeURIComponent(existing.filename)}`,
          { method: 'DELETE' }
        );
        // 从本地列表移除，以便后续检测准确
        state.files = state.files.filter(f => f.filename !== existing.filename);
        replaced++;
      } catch (e) {
        console.error('替换删除旧文件失败:', e);
      }
    }

    statusEl.textContent = '上传中';
    statusEl.className = 'queue-item-status uploading';

    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch(url, { method: 'POST', body: formData });

      if (!response.ok) {
        const text = await response.text();
        let msg = `服务器错误 (${response.status})`;
        try { const json = JSON.parse(text); msg = json.message || msg; } catch (e) {}
        throw new Error(msg);
      }

      const data = await response.json();
      if (!data.success) throw new Error(data.message || '上传失败');

      const label = existing ? '✅ 已替换' : '✅ 完成';
      statusEl.textContent = label;
      statusEl.className = 'queue-item-status success';
      if (itemEl) itemEl.querySelector('.queue-item-icon').textContent = '✅';
      completed++;
    } catch (err) {
      statusEl.textContent = '❌ 失败';
      statusEl.className = 'queue-item-status error';
      statusEl.title = err.message;
      if (itemEl) itemEl.querySelector('.queue-item-icon').textContent = '❌';
      failed++;
      console.error('Upload error:', file.name, err);
    }

    updateSummary();
  }

  // 刷新文件列表
  await loadFiles();
  await loadDepartments();

  // 显示结果
  const parts = [];
  if (completed > 0) parts.push(`${completed} 个上传成功`);
  if (replaced > 0) parts.push(`${replaced} 个替换旧版`);
  if (failed > 0) parts.push(`${failed} 个失败`);
  if (failed === 0) {
    showToast(parts.join('，'), 'success');
  } else {
    showToast(parts.join('，'), 'error');
  }

  // 延迟隐藏队列
  setTimeout(() => {
    uploadQueue.style.display = 'none';
  }, 3000);
}

async function deleteFile(filename) {
  await fetchAPI(
    `/api/files/${encodeURIComponent(state.currentDept)}/${encodeURIComponent(state.currentQuarter)}/${encodeURIComponent(filename)}`,
    { method: 'DELETE' }
  );
  showToast('文件已删除', 'success');
  await loadFiles();
  await loadDepartments(); // 更新部门文件计数
}

// ============ 工具函数 ============

/**
 * 从文件名中提取人名
 * 格式: ...-部门-人名.xlsx  → 取最后一个"-"到扩展名之间的文字
 * 例如: "2026圆通国际绩效承诺书-商贸供应链物流中心-钱凯南.xlsx" → "钱凯南"
 */
function extractName(filename) {
  // 去掉扩展名
  const nameWithoutExt = filename.replace(/\.[^.]+$/, '');
  // 以"-"分割
  const parts = nameWithoutExt.split('-');
  // 取最后一段（2-4个中文字符）
  const lastPart = parts[parts.length - 1].trim();
  // 如果最后一段包含中文名（2-4字），返回它
  if (/^[一-龥·]{2,4}$/.test(lastPart)) {
    return lastPart;
  }
  // 尝试从后向前找第一个纯中文段
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i].trim();
    if (/^[一-龥·]{2,4}$/.test(p)) {
      return p;
    }
  }
  // 兜底：返回最后一段
  return lastPart || '未知';
}

// ============ 渲染 ============
function renderDepartments() {
  deptNav.innerHTML = state.departments.map(dept => `
    <div class="dept-item${dept.name === state.currentDept ? ' active' : ''}"
         data-dept="${dept.name}">
      <span class="dept-name">${dept.name}</span>
      <span class="dept-badge">${dept.totalFiles}</span>
    </div>
  `).join('');
}

function renderFiles() {
  // 更新计数
  fileCount.textContent = `共 ${state.files.length} 个文件`;

  if (state.files.length === 0) {
    fileTableBody.innerHTML = '';
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');

  // 图标映射
  function getFileIcon(filename) {
    const ext = filename.split('.').pop().toLowerCase();
    const iconMap = {
      pdf: '📄',
      doc: '📝', docx: '📝',
      xls: '📊', xlsx: '📊',
      jpg: '🖼️', jpeg: '🖼️', png: '🖼️', gif: '🖼️',
      zip: '📦', rar: '📦',
      ppt: '📑', pptx: '📑'
    };
    return iconMap[ext] || '📎';
  }

  fileTableBody.innerHTML = state.files.map(file => {
    const personName = extractName(file.displayName);
    return `
    <tr>
      <td class="col-name">
        <div class="file-name">
          <span class="file-icon">${getFileIcon(file.displayName)}</span>
          <span class="file-name-text">${file.displayName}</span>
        </div>
      </td>
      <td class="col-person"><span>${personName}</span></td>
      <td class="col-size">${file.size}</td>
      <td class="col-date">${file.uploadTime}</td>
      <td class="col-actions">
        <div class="action-btns">
          <button class="btn-download" data-download="${file.filename}">下载</button>
          <button class="btn-delete" data-delete="${file.filename}" data-name="${file.displayName}">删除</button>
        </div>
      </td>
    </tr>`;
  }).join('');
}

/**
 * 在当前文件列表中查找同名文件（按提取的人名匹配）
 */
function findExistingFileByPerson(personName) {
  return state.files.find(f => extractName(f.displayName) === personName);
}

// ============ 事件处理 ============
function bindEvents() {
  // 部门导航点击（事件委托）
  deptNav.addEventListener('click', (e) => {
    const deptItem = e.target.closest('.dept-item');
    if (!deptItem) return;
    const deptName = deptItem.dataset.dept;
    selectDepartment(deptName);
  });

  // 季度按钮点击
  quarterButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const quarter = btn.dataset.quarter;
      setActiveQuarter(quarter);
      breadcrumbQuarter.textContent = quarter;
      loadFiles();
    });
  });

  // 上传区域点击（点击空白区域也可触发文件选择）
  uploadArea.addEventListener('click', (e) => {
    // 如果用户点击的是 label 或 input 本身，让浏览器原生行为处理
    if (e.target === uploadBtn || e.target === fileInput) return;
    fileInput.click();
  });

  // 文件选择后自动上传
  fileInput.addEventListener('change', () => {
    if (fileInput.files.length > 0) {
      uploadFiles(fileInput.files);
      fileInput.value = ''; // 清空以便重新选择同一文件
    }
  });

  // 拖拽上传
  uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadArea.classList.add('drag-over');
  });

  uploadArea.addEventListener('dragleave', (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadArea.classList.remove('drag-over');
  });

  uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    uploadArea.classList.remove('drag-over');

    if (e.dataTransfer.files.length > 0) {
      uploadFiles(e.dataTransfer.files);
    }
  });

  // 文件操作（下载/删除）- 事件委托
  fileTableBody.addEventListener('click', (e) => {
    const downloadBtn = e.target.closest('.btn-download');
    const deleteBtn = e.target.closest('.btn-delete');

    if (downloadBtn) {
      const filename = downloadBtn.dataset.download;
      downloadFile(filename);
    }

    if (deleteBtn) {
      const filename = deleteBtn.dataset.delete;
      const displayName = deleteBtn.dataset.name;
      openDeleteModal(filename, displayName);
    }
  });

  // 删除弹窗
  $('#cancelDelete').addEventListener('click', closeDeleteModal);
  $('#confirmDelete').addEventListener('click', confirmDelete);
  deleteModal.addEventListener('click', (e) => {
    if (e.target === deleteModal) closeDeleteModal();
  });
}

function selectDepartment(deptName) {
  state.currentDept = deptName;
  breadcrumbDept.textContent = deptName;

  // 更新侧边栏激活状态
  $$('.dept-item').forEach(item => {
    item.classList.toggle('active', item.dataset.dept === deptName);
  });

  loadFiles();
}

function setActiveQuarter(quarter) {
  state.currentQuarter = quarter;
  quarterButtons.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.quarter === quarter);
  });
  breadcrumbQuarter.textContent = quarter;
}

function downloadFile(filename) {
  const url = `/api/download/${encodeURIComponent(state.currentDept)}/${encodeURIComponent(state.currentQuarter)}/${encodeURIComponent(filename)}`;
  window.open(url, '_blank');
}

function openDeleteModal(filename, displayName) {
  state.deleteTarget = filename;
  deleteFileName.textContent = displayName;
  deleteModal.style.display = 'flex';
}

function closeDeleteModal() {
  state.deleteTarget = null;
  deleteModal.style.display = 'none';
}

function confirmDelete() {
  if (state.deleteTarget) {
    deleteFile(state.deleteTarget);
  }
  closeDeleteModal();
}

// ============ Toast 通知 ============
function showToast(message, type = 'success') {
  toastMessage.textContent = message;
  toast.className = 'toast ' + type;
  toastIcon.textContent = type === 'success' ? '✅' : '❌';
  toast.style.display = 'flex';

  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => {
    toast.style.display = 'none';
  }, 3000);
}

// ============ 启动 ============
document.addEventListener('DOMContentLoaded', init);
