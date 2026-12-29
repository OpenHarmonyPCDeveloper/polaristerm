// 会话侧栏设计稿的行为。属于设计稿页面，不属于应用的组件。
// 规定见 design/spec.md 第五至七节、第九节。
// 真机的网页内核是 Chromium 132：菜单的方向键导航要自己写（内置写法从 150 起才有）；
// 菜单的位置按触发它的位置摆放，不依赖锚点定位。
(() => {
  'use strict';

  const params = new URLSearchParams(location.search);
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const byId = (id) => document.getElementById(id);
  const ACCENTS = ['graphite', 'midnight', 'onedark', 'dracula', 'nord', 'solarized', 'light'];
  const M = 8; // 菜单与窗口边缘的最小距离
  const esc = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const stage = byId('stage');
  const log = byId('log');
  const logText = byId('log-text');
  const list = byId('sb-list');
  const count = byId('sb-count');
  const errorBar = byId('sb-error');
  const filterInput = byId('sb-filter');
  const toast = byId('toast');
  const toastText = byId('toast-text');
  const toastUndo = byId('toast-undo');
  const qc = byId('qc');
  const qcHelp = byId('qc-help');
  const tip = byId('tip');

  /* ===== 配色 ===== */
  function setAccent(id) {
    if (!ACCENTS.includes(id)) id = 'graphite';
    stage.dataset.accent = id;
    $$('[data-accent-pick]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.accentPick === id)));
  }
  $$('[data-accent-pick]').forEach((b) => b.addEventListener('click', () => setAccent(b.dataset.accentPick)));
  setAccent(params.get('accent') || 'graphite');

  function note(text) {
    logText.textContent = text;
    log.hidden = false;
  }

  /* ===== 示例数据 ===== */
  const GROUPS = [{ id: 'prod', name: '生产环境' }, { id: 'dev', name: '开发环境' }];
  const PROFILES = [
    { id: 'p1', name: '跳板机', proto: 'ssh', addr: 'deploy@jump.example.com:22', fav: true, group: null, online: true, time: '2 分钟前' },
    { id: 'p2', name: '文件服务器', proto: 'ftp', addr: 'ftp.example.com:21', fav: false, group: null, online: false, time: '20 天前' },
    { id: 'p3', name: '数据库主库', proto: 'ssh', addr: 'dba@db1.example.com:2222', fav: false, group: 'prod', online: false, time: '2 天前' },
    { id: 'p4', name: '备份机', proto: 'ssh', addr: 'ops@backup.example.com:22', fav: false, group: 'prod', online: false, time: '9 天前' },
    { id: 'p5', name: '构建服务器', proto: 'ssh', addr: 'ci@build.internal.example.com:22', fav: false, group: 'dev', online: true, time: '3 小时前' },
    { id: 'p6', name: '桌面测试', proto: 'vnc', addr: 'vnc.example.com:5900', fav: false, group: 'dev', online: false, time: '5 天前' },
    { id: 'p7', name: '日志服务器', proto: 'ssh', addr: 'logs@example.com:22', fav: false, group: 'prod', online: false, time: '12 天前' },
    { id: 'p8', name: '预发布环境', proto: 'ssh', addr: 'deploy@staging.example.com:22', fav: false, group: 'dev', online: false, time: '昨天' },
    { id: 'p9', name: '树莓派', proto: 'ssh', addr: 'pi@raspberry.example.com:22', fav: false, group: null, online: false, time: '33 天前' },
  ];
  const NEW_PROFILE = { id: 'p10', name: '数据库 db1', proto: 'ssh', addr: 'deploy@example.com:22', fav: false, group: null, online: false, time: '刚刚', isNew: true };
  let extra = []; // 「保存为档案之后」那一幅里多出来的档案
  let filterText = '';
  const allProfiles = () => PROFILES.concat(extra);
  const byIdProfile = (id) => allProfiles().find((p) => p.id === id);
  // 地址写成在快速连接框里输入的样子：SSH 是「用户@主机:端口」，其余带协议名
  const address = (p) => (p.proto === 'ssh' ? p.addr : `${p.proto}://${p.addr}`);

  /* ===== 侧栏的几种状态 ===== */
  function renderItem(p) {
    const li = document.createElement('li');
    li.className = 'sb-item' + (p.isNew ? ' is-new' : '');
    li.dataset.id = p.id;
    const spoken = [p.online ? '在线' : '', p.fav ? '已收藏' : ''].filter(Boolean).join('，');
    li.innerHTML = `
      <button class="sb-item-main" type="button">
        <span class="sb-dot" data-state="${p.online ? 'online' : 'offline'}" aria-hidden="true"></span>
        <span class="sb-item-text">
          <span class="sb-row1"><span class="sb-name">${esc(p.name)}${spoken ? `<span class="sr-only">（${spoken}）</span>` : ''}</span><span class="sb-time">${p.time}</span></span>
          <span class="sb-addr">${esc(address(p))}</span>
        </span>
        ${p.fav ? '<svg class="sb-star" aria-hidden="true"><use href="#i-star"/></svg>' : ''}
      </button>
      <button class="iconbtn sb-item-more" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="「${esc(p.name)}」的操作"><svg class="icon" aria-hidden="true"><use href="#i-more"/></svg></button>`;
    return li;
  }

  function renderSection(title, items) {
    const box = document.createElement('details');
    box.className = 'sb-group';
    box.open = true;
    const summary = document.createElement('summary');
    summary.innerHTML = `<svg class="chev icon" aria-hidden="true"><use href="#i-chev"/></svg>${esc(title)}<span class="sb-group-count">${items.length}</span>`;
    const ul = document.createElement('ul');
    ul.className = 'sb-items';
    items.forEach((p) => ul.append(renderItem(p)));
    box.append(summary, ul);
    return box;
  }

  function renderProfiles() {
    const all = allProfiles();
    const needle = filterText.toLowerCase();
    const shown = all.filter((p) => !needle || `${p.name} ${address(p)}`.toLowerCase().includes(needle));
    list.removeAttribute('aria-busy');
    count.textContent = filterText ? `${shown.length} / ${all.length}` : String(all.length);
    if (filterText && shown.length === 0) {
      const row = document.createElement('div');
      row.className = 'sb-none';
      row.innerHTML = '<span>没有符合的档案</span><button type="button" data-clear>清除筛选</button>';
      list.replaceChildren(row);
      return;
    }
    const parts = [];
    const fav = all.filter((p) => p.fav && shown.includes(p));
    if (fav.length) parts.push(renderSection('收藏', fav));
    GROUPS.forEach((g) => {
      const items = all.filter((p) => !p.fav && p.group === g.id && shown.includes(p));
      if (items.length) parts.push(renderSection(g.name, items));
    });
    const loose = all.filter((p) => !p.fav && !p.group && shown.includes(p));
    if (loose.length) parts.push(renderSection('未分组', loose));
    list.replaceChildren(...parts);
  }

  function setSidebar(next) {
    closeMenus('pointer');
    hideTip();
    errorBar.hidden = next !== 'error';
    filterInput.hidden = next === 'error';
    qcHelp.hidden = next !== 'quick';
    qc.value = next === 'quick' ? 'jump.example.com 22' : '';
    qc.setAttribute('aria-invalid', String(next === 'quick'));
    hideToast();
    extra = next === 'saved' ? [NEW_PROFILE] : [];
    if (next === 'loading') {
      // 读取中：保留位置的骨架；读完之前不能操作
      list.setAttribute('aria-busy', 'true');
      count.textContent = '';
      const status = document.createElement('p');
      status.className = 'sb-reading';
      status.setAttribute('role', 'status');
      status.textContent = '正在读取档案…';
      const skel = document.createElement('div');
      skel.className = 'sb-skel';
      skel.setAttribute('aria-hidden', 'true');
      skel.innerHTML = '<i></i>'.repeat(9);
      list.replaceChildren(status, skel);
      return;
    }
    if (next === 'error') {
      count.textContent = '';
      list.replaceChildren();
      return;
    }
    if (next === 'empty') {
      count.textContent = '0';
      const box = document.createElement('div');
      box.className = 'sb-empty';
      box.innerHTML = '<p>还没有会话档案</p><p>点「新建连接」创建一个，或连接 SSH 后点「保存为档案」</p><button class="btn btn--secondary" type="button" data-open="new">新建连接</button>';
      list.replaceChildren(box);
      return;
    }
    filterText = next === 'filter' ? 'zzz' : '';
    filterInput.value = filterText;
    renderProfiles();
    if (next === 'saved') showToast('已保存为档案「数据库 db1」', true);
  }

  filterInput.addEventListener('input', () => { filterText = filterInput.value.trim(); renderProfiles(); });
  list.addEventListener('click', (event) => {
    if (!event.target.closest('[data-clear]')) return;
    filterInput.value = '';
    filterText = '';
    renderProfiles();
    filterInput.focus();
  });
  errorBar.addEventListener('click', (event) => {
    if (!event.target.closest('[data-retry]')) return;
    setSidebar('loading');
    setTimeout(() => setSidebar('normal'), 600);
  });

  /* ===== 操作回执：不抢焦点；带「撤销」的保留到用户处理 ===== */
  let toastTimer = 0;
  function showToast(text, undo) {
    toastText.textContent = text;
    toastUndo.hidden = !undo;
    toast.hidden = false;
    clearTimeout(toastTimer);
    if (!undo) toastTimer = setTimeout(hideToast, 3000);
  }
  function hideToast() {
    clearTimeout(toastTimer);
    toast.hidden = true;
  }
  byId('toast-close').addEventListener('click', hideToast);
  toast.addEventListener('focusin', () => clearTimeout(toastTimer));
  toastUndo.addEventListener('click', () => {
    extra = [];
    renderProfiles();
    hideToast();
    note('已撤销保存为档案');
  });

  /* ===== 完整地址的提示：只在地址显示不全时出现 ===== */
  let tipFor = null;
  function showTip(addr) {
    if (addr.scrollWidth <= addr.clientWidth) return;
    tip.textContent = addr.textContent;
    tip.hidden = false;
    const r = addr.getBoundingClientRect();
    tip.style.left = `${Math.max(M, Math.min(r.left, innerWidth - tip.offsetWidth - M))}px`;
    tip.style.top = `${r.bottom + 4}px`;
    tipFor = addr;
    addr.closest('.sb-item-main').setAttribute('aria-describedby', 'tip');
  }
  function hideTip() {
    if (tipFor) tipFor.closest('.sb-item-main').removeAttribute('aria-describedby');
    tipFor = null;
    tip.hidden = true;
  }
  list.addEventListener('mouseover', (event) => {
    const main = event.target.closest('.sb-item-main');
    if (!main) return;
    const addr = $('.sb-addr', main);
    if (tipFor === addr) return;
    hideTip();
    showTip(addr);
  });
  list.addEventListener('mouseout', (event) => {
    if (!event.target.closest('.sb-item-main')) return;
    if (!event.relatedTarget || !event.relatedTarget.closest('.sb-item-main')) hideTip();
  });
  list.addEventListener('focusin', (event) => {
    const main = event.target.closest('.sb-item-main');
    hideTip();
    if (main) showTip($('.sb-addr', main));
  });
  list.addEventListener('focusout', hideTip);

  /* ===== 对话框：打开、点遮罩、Esc、回执 ===== */
  function isDirty(dlg) {
    return $$('[data-track]', dlg).some((input) => input.value !== input.defaultValue || input.checked !== input.defaultChecked);
  }
  function open(dlg) {
    if (!dlg.open) dlg.showModal();
  }
  // 点遮罩：Chromium 132 没有声明式写法，自己判断点击是否落在对话框之外
  function onBackdropClick(dlg, event) {
    if (event.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (inside) return;
    const mode = dlg.dataset.dismiss;
    if (mode === 'close') { dlg.close('dismiss'); return; }
    if (mode === 'keep') {
      if (isDirty(dlg)) showKeepHint(dlg);
      else dlg.close('dismiss');
    }
    // 其余对话框点遮罩不作应答；编辑器的关闭请求另行处理
  }
  function showKeepHint(dlg) {
    const hint = $('[data-role="hint"]', dlg);
    if (!hint) return;
    hint.textContent = hint.dataset.keep;
    hint.classList.add('is-on');
  }
  $$('[data-close]').forEach((button) => button.addEventListener('click', () => {
    button.closest('dialog').close(button.dataset.close || 'cancel');
  }));
  $$('dialog.dlg').forEach((dlg) => {
    // 编辑器的 Esc 由它自己处理（先问要不要保存）
    if (dlg.id !== 'dlg-editor') dlg.addEventListener('cancel', (event) => { event.preventDefault(); dlg.close('cancel'); });
    dlg.addEventListener('click', (event) => onBackdropClick(dlg, event));
    // 输入法正在输入时按回车不提交
    dlg.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.isComposing) event.preventDefault();
    });
    dlg.addEventListener('close', () => {
      const hint = $('[data-role="hint"]', dlg);
      if (hint) { hint.classList.remove('is-on'); hint.textContent = ''; }
      if (dlg.returnValue) note(`「${$('.dlg-title', dlg).textContent.replace(/\s+/g, ' ').trim()}」返回 ${dlg.returnValue}`);
    });
    // 改动内容后，点遮罩留下的提示撤掉（必填项的提示由新建连接自己维护）
    if (dlg.id !== 'dlg-new') {
      $$('[data-track]', dlg).forEach((input) => input.addEventListener('input', () => {
        const hint = $('[data-role="hint"]', dlg);
        if (hint) { hint.classList.remove('is-on'); hint.textContent = ''; }
      }));
    }
  });

  /* ===== 新建连接：按钮不能点时写明原因 ===== */
  const newDlg = byId('dlg-new');
  const newHint = $('[data-role="hint"]', newDlg);
  function updateNew() {
    const missing = $$('[data-req]', newDlg).find((input) => input.value.trim() === '');
    newHint.textContent = missing ? missing.dataset.req : '';
    newHint.classList.toggle('is-on', Boolean(missing));
    $$('[data-role="save"], [data-role="primary"]', newDlg).forEach((b) => { b.disabled = Boolean(missing); });
  }
  newDlg.addEventListener('input', updateNew);
  newDlg.addEventListener('submit', (event) => {
    // 表单里只有「连接」是提交按钮
    event.preventDefault();
    newDlg.close('connect');
  });
  newDlg.addEventListener('click', (event) => {
    if (event.target.closest('[data-act="save"]')) { newDlg.close('save'); return; }
    const auth = event.target.closest('[data-auth]');
    if (!auth) return;
    $$('[data-auth]', newDlg).forEach((b) => b.setAttribute('aria-pressed', String(b === auth)));
    $$('[data-auth-field]', newDlg).forEach((f) => { f.hidden = f.dataset.authField !== auth.dataset.auth; });
    $$('[data-auth-help]', newDlg).forEach((f) => { f.hidden = f.dataset.authHelp !== auth.dataset.auth; });
  });
  const editDlg = byId('dlg-edit');
  editDlg.addEventListener('submit', (event) => {
    // 表单里只有「保存」是提交按钮
    event.preventDefault();
    editDlg.close('save');
    showToast('已保存对「跳板机」的更改', false);
  });

  /* ===== 保存为档案：保存后侧栏里出现新档案，带回执 ===== */
  const saveDlg = byId('dlg-save');
  saveDlg.addEventListener('submit', (event) => {
    // 表单里只有「保存」是提交按钮
    event.preventDefault();
    saveDlg.close('save');
    NEW_PROFILE.name = $('#dlg-save-name').value.trim() || NEW_PROFILE.name;
    setSidebar('saved');
  });

  /* ===== 编辑器：有未保存的修改时先问；保存进行中不能关闭 ===== */
  const editor = byId('dlg-editor');
  const editorClose = byId('dlg-editor-close');
  const editorPrimary = $('[data-role="primary"]', editor);
  const editorStateEl = $('[data-role="state"]', editor);
  let editorTimer = 0;
  // 编辑器的状态：dirty（已修改）、saving（正在保存）、saved（已保存）
  let editorState = 'dirty';
  function setEditorState(state) {
    editorState = state;
    editorPrimary.disabled = state !== 'dirty';
    editorPrimary.classList.toggle('btn--busy', state === 'saving');
    editorStateEl.dataset.state = state;
    editorStateEl.innerHTML = state === 'saving'
      ? '<span class="spin" aria-hidden="true"></span>正在保存…'
      : state === 'dirty' ? '已更改' : '已保存';
  }
  function saveEditor(done) {
    setEditorState('saving');
    editorTimer = setTimeout(() => { setEditorState('saved'); note('app.conf 已保存'); done?.(); }, 700);
  }
  function requestClose() {
    if (editorState === 'saving') return;
    if (editorState === 'saved') { editor.close('close'); return; }
    open(editorClose);
  }
  editor.addEventListener('submit', (event) => {
    event.preventDefault();
    if (editorState === 'saving') return;
    saveEditor();
  });
  editor.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); editor.requestSubmit(); }
  });
  // 关闭图标、「关闭」按钮、Esc 都先经过这里（拦在通用的关闭处理之前）
  editor.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) { event.stopImmediatePropagation(); requestClose(); }
  }, true);
  editor.addEventListener('cancel', (event) => { event.preventDefault(); requestClose(); });
  editor.addEventListener('close', () => { clearTimeout(editorTimer); setEditorState('dirty'); });
  editorClose.addEventListener('submit', (event) => {
    // 「放弃更改」和「保存」都是提交按钮，按按下的是哪一个处理
    event.preventDefault();
    const choice = event.submitter ? event.submitter.value : 'cancel';
    editorClose.close(choice);
    if (choice === 'discard') editor.close('discard');
    if (choice === 'save') saveEditor(() => editor.close('save'));
  });

  /* ===== 主窗口的三种画面 =====
     终端（其余画面默认的样子）；文件传输面板（只在打开远程文件时出现）；右侧的密钥管理面板。 */
  const app = byId('app');
  const term = byId('app-term');
  const ft = byId('ft');
  const keysPanel = byId('kp');
  function setStage(mode) {
    app.classList.toggle('app--kp', mode === 'keys');
    term.hidden = mode !== 'term';
    ft.hidden = mode !== 'ft';
    keysPanel.hidden = mode !== 'keys';
  }

  /* ===== 打开远程文件：读取期间文件传输面板顶部有一行进行中的提示，「编辑」暂时不能点 ===== */
  const ftStatus = byId('ft-status');
  const ftEdit = byId('ft-edit');
  const ftReceipt = byId('ft-receipt');
  let ftTimer = 0;
  let ftReceiptTimer = 0;
  function stopOpening() {
    clearTimeout(ftTimer);
    ftStatus.hidden = true;
    ftEdit.disabled = false;
  }
  function openRemoteFile() {
    setSidebar('normal');
    setStage('ft');
    ftReceipt.hidden = true;
    ftStatus.hidden = false;
    ftEdit.disabled = true;
    // 读完以后这一行消失，编辑器打开。导出图片时停在读取中这一幅
    if (!exportId) ftTimer = setTimeout(() => { stopOpening(); OPEN.editor(); }, 1500);
  }
  ftEdit.addEventListener('click', openRemoteFile);
  byId('ft-cancel').addEventListener('click', () => {
    // 放弃读取：编辑器不打开，「编辑」旁边显示回执
    stopOpening();
    ftReceipt.hidden = false;
    clearTimeout(ftReceiptTimer);
    ftReceiptTimer = setTimeout(() => { ftReceipt.hidden = true; }, 3000);
    ftEdit.focus();
  });
  editor.addEventListener('close', () => { if (!ft.hidden) ftEdit.focus(); });

  /* ===== 密钥管理：从设置「凭证与密钥」分区的「打开」进入；生成密钥、复制公钥 ===== */
  const vault = byId('dlg-vault');
  const keysList = byId('kp-list');
  const keysEmpty = byId('kp-empty');
  const keysGen = byId('kp-gen');
  const keysReceipt = byId('kp-receipt');
  const keysReceiptText = byId('kp-receipt-text');
  const keygen = byId('dlg-keygen');
  const keygenName = byId('dlg-keygen-name');
  const keygenPrimary = $('[data-role="primary"]', keygen);
  const keygenHint = $('[data-role="hint"]', keygen);
  let keysReceiptTimer = 0;
  let keys = [];
  const copyTimers = new Map();
  // 示例里的三把密钥：第三把没有公钥
  const KEY_SEED = [{ name: 'deploy-key', algo: 'Ed25519' }, { name: 'legacy-server', algo: 'RSA 2048' }, { name: 'no-pub', algo: 'ECDSA 256', pub: false }];
  // 指纹按名称算出来，是示例值
  function fakeFp(name) {
    const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let h = 2166136261;
    let out = 'SHA256:';
    for (let round = 0; round < 43; round++) {
      for (const ch of name + round) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
      out += abc[(h >>> 0) % 64];
    }
    return out;
  }
  const COPY_LABEL = '<svg class="icon" aria-hidden="true"><use href="#i-copy"/></svg>复制公钥';
  const COPIED_LABEL = '<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>已复制';
  function renderKeys() {
    keysList.innerHTML = keys.map((k) => `
      <li class="kp-item">
        <div class="kp-item-r1"><span class="kp-name">${esc(k.name)}</span><span class="kp-algo">${esc(k.algo)}</span></div>
        <div class="kp-item-r2">
          <code class="kp-fp" title="${esc(k.fp)}">${esc(k.fp)}</code>
          ${k.pub === false
            ? '<span class="kp-nopub">没有公钥</span>'
            : `<button class="btn btn--secondary" type="button" data-copy="${esc(k.name)}" aria-label="复制 ${esc(k.name)} 的公钥">${COPY_LABEL}</button>`}
        </div>
      </li>`).join('');
    keysList.hidden = keys.length === 0;
    keysEmpty.hidden = keys.length > 0;
    // 没有密钥时只留空状态里的那一个「生成密钥」，工具行里的那一个不显示
    keysGen.hidden = keys.length === 0;
  }
  function showKeys(list) {
    keys = list.map((k) => ({ pub: true, ...k, fp: fakeFp(k.name) }));
    keysReceipt.hidden = true;
    renderKeys();
    setSidebar('normal');
    setStage('keys');
  }
  keysList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-copy]');
    if (!button) return;
    // 复制成功以后按钮自己写成「已复制」，3 秒后恢复；焦点不离开按钮
    const name = button.dataset.copy;
    button.dataset.copied = '';
    button.innerHTML = COPIED_LABEL;
    button.setAttribute('aria-label', `已复制 ${name} 的公钥`);
    note(`已复制 ${name} 的公钥`);
    clearTimeout(copyTimers.get(name));
    copyTimers.set(name, setTimeout(() => {
      delete button.dataset.copied;
      button.innerHTML = COPY_LABEL;
      button.setAttribute('aria-label', `复制 ${name} 的公钥`);
    }, 3000));
  });
  function updateKeygen() {
    const empty = keygenName.value.trim() === '';
    keygenPrimary.disabled = empty;
    keygenName.removeAttribute('aria-invalid');
    keygenHint.classList.remove('is-danger');
    keygenHint.textContent = empty ? '请填写密钥名称' : '';
    keygenHint.classList.toggle('is-on', empty);
  }
  function openKeygen() {
    keygenName.value = '';
    updateKeygen();
    open(keygen);
  }
  keysGen.addEventListener('click', openKeygen);
  byId('kp-gen-empty').addEventListener('click', openKeygen);
  keygen.addEventListener('input', updateKeygen);
  keygen.addEventListener('submit', (event) => {
    // 表单里只有「生成」是提交按钮
    event.preventDefault();
    const name = keygenName.value.trim();
    if (name === '') return;
    if (keys.some((k) => k.name === name)) {
      keygenName.setAttribute('aria-invalid', 'true');
      keygenHint.textContent = '已经有同名的密钥，请换一个名称。';
      keygenHint.classList.add('is-on', 'is-danger');
      return;
    }
    keygen.close('generate');
  });
  keygen.addEventListener('close', (event) => {
    if (event.target.returnValue !== 'generate') return;
    keys.push({ name: keygenName.value.trim(), algo: 'Ed25519', pub: true, fp: fakeFp(keygenName.value.trim()) });
    renderKeys();
    // 第一把密钥生成后，空状态里的按钮已经不在了，焦点移到工具行的「生成密钥」
    if (keys.length === 1) requestAnimationFrame(() => keysGen.focus());
    keysReceiptText.textContent = `已生成 ${keygenName.value.trim()}`;
    keysReceipt.hidden = false;
    clearTimeout(keysReceiptTimer);
    keysReceiptTimer = setTimeout(() => { keysReceipt.hidden = true; }, 3000);
  });
  // 设置窗口：Esc 和关闭图标关闭；点遮罩不关闭（规范第十四节第 1 条），所以不处理遮罩上的点击
  vault.addEventListener('cancel', (event) => { event.preventDefault(); vault.close('cancel'); });
  byId('sw-close').addEventListener('click', () => vault.close('cancel'));
  // 「打开」：设置窗口关闭，主窗口右侧出现密钥管理面板，焦点落在「生成密钥」
  byId('sw-open-keys').addEventListener('click', () => {
    vault.close('open-keys');
    showKeys(KEY_SEED);
    requestAnimationFrame(() => keysGen.focus());
  });
  byId('kp-close').addEventListener('click', () => { setStage('term'); });

  /* ===== 菜单 ===== */
  const menu = byId('menu');
  const moveMenu = byId('menu-move');
  const groupsMenu = byId('menu-groups');
  const menus = [menu, moveMenu, groupsMenu];
  const INVOKERS = '.sb-item-more, #sb-groups';
  const groupsBtn = byId('sb-groups');
  let invoker = null;       // 关闭后焦点回到这里
  let focusFallback = null; // 操作之后列表重新画过、「⋯」按钮换了新的时候，焦点改落在这里
  let menuProfile = null;
  let scrollMarks = [];     // 打开菜单时各个可滚动区域的位置；位置变了才关闭

  // 第一项就是单击档案的动作；做不到的操作不列出来
  function itemsFor(p) {
    return [
      { act: 'connect', text: '连接' },
      ...(p.proto === 'ssh' ? [{ act: 'sftp', text: 'SFTP 文件' }] : []),
      '—',
      { act: 'edit', text: '编辑…' },
      { act: 'rename', text: '重命名…' },
      { act: p.fav ? 'unfav' : 'fav', text: p.fav ? '取消收藏' : '收藏' },
      { act: 'move', text: '移动到分组', sub: true },
      '—',
      { act: 'delete', text: '删除…', danger: true },
    ];
  }

  function fillMenu(el, items) {
    el.replaceChildren(...items.map((item) => {
      if (item === '—') {
        const sep = document.createElement('div');
        sep.className = 'menu-sep';
        sep.setAttribute('role', 'separator');
        return sep;
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'menu-item' + (item.danger ? ' menu-item--danger' : '');
      button.setAttribute('role', item.checked === undefined ? 'menuitem' : 'menuitemradio');
      button.tabIndex = -1;
      button.textContent = item.text;
      if (item.act) button.dataset.act = item.act;
      if (item.checked !== undefined) button.setAttribute('aria-checked', String(item.checked));
      if (item.sub) button.setAttribute('aria-haspopup', 'menu');
      if (item.sub || item.checked) {
        button.insertAdjacentHTML('beforeend', `<svg class="icon" aria-hidden="true"><use href="#${item.sub ? 'i-arrow' : 'i-check'}"/></svg>`);
      }
      return button;
    }));
  }

  // 摆放：先显示再量尺寸。anchor 是触发它的位置（按钮的范围或鼠标点）：
  // 默认在下方展开，下方放不下、上方放得下时改到上方，最后收进窗口边缘以内。
  // 这里的「窗口」指画面里的应用窗口
  function place(el, anchor, alignRight) {
    // 量的是排版尺寸：菜单展开时有一个很小的缩放过渡，用 boundingClientRect 会量到缩放中的大小
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const win = byId('app').getBoundingClientRect();
    const gap = anchor.height ? 4 : 0;
    const left = alignRight ? anchor.right - w : anchor.left;
    el.style.left = `${Math.max(win.left + M, Math.min(left, win.right - w - M))}px`;
    let top = anchor.bottom + gap;
    if (top + h > win.bottom - M && anchor.top - gap - h >= win.top + M) top = anchor.top - gap - h;
    el.style.top = `${Math.max(win.top + M, Math.min(top, win.bottom - h - M))}px`;
  }

  function markScroll() {
    scrollMarks = [list, document.scrollingElement].map((el) => [el, el.scrollTop, el.scrollLeft]);
  }
  function openMenu(el, anchor, alignRight, from, profile) {
    closeMenus('switch');
    el.showPopover();
    place(el, anchor, alignRight);
    invoker = from;
    menuProfile = profile || menuProfile;
    from?.setAttribute('aria-expanded', 'true');
    markScroll();
    $('.menu-item:not([aria-disabled="true"])', el)?.focus();
  }

  function closeMenus(reason) {
    // reason：keyboard、item、pointer、switch
    const target = invoker;
    const refocus = (reason === 'keyboard' || reason === 'item') && invoker;
    menus.forEach((el) => { if (el.matches(':popover-open')) el.hidePopover(); });
    $$(INVOKERS).forEach((b) => b.setAttribute('aria-expanded', 'false'));
    if (reason !== 'switch') invoker = null;
    if (refocus) {
      if (target.isConnected) target.focus();
      else (focusFallback?.() || list).focus();
    }
  }

  function openProfileMenu(profile, anchor, alignRight, from) {
    fillMenu(menu, itemsFor(profile));
    focusFallback = () => $(`.sb-item[data-id="${profile.id}"] .sb-item-more`, list);
    openMenu(menu, anchor, alignRight, from, profile);
  }

  // 从「⋯」按钮打开：菜单的右缘与按钮的右缘对齐。再点一次是关闭
  function toggleFromButton(button, profile) {
    if (button.getAttribute('aria-expanded') === 'true') { closeMenus('keyboard'); return; }
    openProfileMenu(profile, button.getBoundingClientRect(), true, button);
  }

  // 子菜单：出现在父项的右侧，放不下时改到左侧
  function openMove(item) {
    const p = menuProfile;
    fillMenu(moveMenu, [
      { text: '未分组', checked: !p.group },
      ...GROUPS.map((g) => ({ act: g.id, text: g.name, checked: p.group === g.id })),
      '—',
      { act: 'new-group', text: '新建分组…' },
    ]);
    closeSub();
    moveMenu.showPopover();
    const win = byId('app').getBoundingClientRect();
    const r = item.getBoundingClientRect();
    const m = { width: moveMenu.offsetWidth, height: moveMenu.offsetHeight };
    moveMenu.style.left = `${r.right + 4 + m.width > win.right - M ? r.left - m.width - 4 : r.right + 4}px`;
    moveMenu.style.top = `${Math.max(win.top + M, Math.min(r.top - 6, win.bottom - m.height - M))}px`;
    item.setAttribute('aria-expanded', 'true');
    $('.menu-item', moveMenu).focus();
  }
  function closeSub() {
    if (moveMenu.matches(':popover-open')) moveMenu.hidePopover();
    const parent = $('[data-act="move"]', menu);
    parent?.setAttribute('aria-expanded', 'false');
    parent?.focus();
  }

  menus.forEach((el) => el.addEventListener('keydown', (event) => {
    const items = $$('.menu-item', el);
    const index = items.indexOf(document.activeElement);
    const key = event.key;
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      items[Math.max(0, Math.min(items.length - 1, index + (key === 'ArrowDown' ? 1 : -1)))]?.focus();
    } else if (key === 'Home' || key === 'End') {
      event.preventDefault();
      (key === 'Home' ? items[0] : items[items.length - 1])?.focus();
    } else if (key === 'Escape') {
      // 在子菜单里按 Esc 只关这一层
      event.preventDefault();
      if (el === moveMenu) closeSub();
      else closeMenus('keyboard');
    } else if (key === 'Tab') {
      // 按 Tab 离开菜单：焦点先回到触发它的位置，Tab 再从那里往下走
      closeMenus('keyboard');
    } else if (el === menu && document.activeElement?.dataset.act === 'move' && (key === 'ArrowRight' || key === 'Enter')) {
      event.preventDefault();
      if (!moveMenu.matches(':popover-open')) openMove(document.activeElement);
    } else if (el === moveMenu && key === 'ArrowLeft') {
      event.preventDefault();
      closeSub();
    }
  }));

  // 点别处、滚动、切到别的窗口：都关闭
  document.addEventListener('pointerdown', (event) => {
    if (!menus.some((el) => el.matches(':popover-open'))) return;
    if (menus.some((el) => el.contains(event.target))) return;
    // 点在「⋯」或「分组」上由它们的单击处理（再点一次是关闭）
    if (event.target.closest(INVOKERS)) return;
    closeMenus('pointer');
  }, true);
  document.addEventListener('scroll', (event) => {
    if (!menus.some((el) => el.matches(':popover-open'))) return;
    const mark = scrollMarks.find(([el]) => el === event.target);
    if (!mark || event.target.scrollTop !== mark[1] || event.target.scrollLeft !== mark[2]) closeMenus('pointer');
  }, true);
  window.addEventListener('blur', () => closeMenus('pointer'));

  function menuAction(act, value) {
    const p = menuProfile;
    if (act === 'connect') note(`连接「${p.name}」`);
    else if (act === 'sftp') note(`用「${p.name}」打开 SFTP 文件传输`);
    else if (act === 'edit') open(editDlg);
    else if (act === 'rename') note(`重命名「${p.name}」会先出现输入框`);
    else if (act === 'fav' || act === 'unfav') { p.fav = act === 'fav'; renderProfiles(); }
    else if (act === 'delete') note(`删除「${p.name}」会先出现确认框`);
    else if (act === 'move-to') {
      p.group = value || null;
      renderProfiles();
      note(`已把「${p.name}」移到${value ? `分组「${GROUPS.find((g) => g.id === value).name}」` : '未分组'}`);
    } else if (act === 'new-group') note('新建分组会先出现输入框');
  }
  menu.addEventListener('click', (event) => {
    const item = event.target.closest('.menu-item');
    if (!item) return;
    if (item.dataset.act === 'move') { openMove(item); return; }
    menuAction(item.dataset.act);
    closeMenus('item');
  });
  moveMenu.addEventListener('click', (event) => {
    const item = event.target.closest('.menu-item');
    if (!item) return;
    menuAction(item.dataset.act === 'new-group' ? 'new-group' : 'move-to', item.dataset.act);
    closeMenus('item');
  });
  groupsMenu.addEventListener('click', (event) => {
    const item = event.target.closest('.menu-item');
    if (!item) return;
    note(item.textContent);
    closeMenus('item');
  });

  groupsBtn.addEventListener('click', () => {
    if (groupsBtn.getAttribute('aria-expanded') === 'true') { closeMenus('keyboard'); return; }
    focusFallback = null;
    fillMenu(groupsMenu, [
      { act: 'new-group', text: '新建分组…' },
      '—',
      ...GROUPS.flatMap((g) => [
        { act: `rename-${g.id}`, text: `重命名「${g.name}」…` },
        { act: `delete-${g.id}`, text: `删除分组「${g.name}」…`, danger: true },
      ]),
    ]);
    openMenu(groupsMenu, groupsBtn.getBoundingClientRect(), false, groupsBtn);
  });

  list.addEventListener('click', (event) => {
    const more = event.target.closest('.sb-item-more');
    if (more) { toggleFromButton(more, byIdProfile(more.closest('.sb-item').dataset.id)); return; }
    const main = event.target.closest('.sb-item-main');
    if (main) note(`连接「${byIdProfile(main.closest('.sb-item').dataset.id).name}」`);
  });
  list.addEventListener('contextmenu', (event) => {
    const item = event.target.closest('.sb-item');
    if (!item) return;
    event.preventDefault();
    // 按鼠标的位置弹出
    openProfileMenu(byIdProfile(item.dataset.id), { left: event.clientX, right: event.clientX, top: event.clientY, bottom: event.clientY, height: 0 }, false, $('.sb-item-more', item));
  });

  /* ===== 快速连接框：回车后无法识别时保留输入，并列出支持的写法 ===== */
  qc.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    const ok = /^([a-z]+:\/\/)?[\w.-]+(@[\w.-]+)?(:\d+)?$/.test(qc.value.trim());
    qc.setAttribute('aria-invalid', String(!ok));
    qcHelp.hidden = ok;
    if (ok) note(`快速连接 ${qc.value}`);
  });
  qc.addEventListener('input', () => { qc.setAttribute('aria-invalid', 'false'); qcHelp.hidden = true; });

  /* ===== 入口 ===== */
  const resetNew = () => {
    $('form', newDlg).reset();
    $$('[data-req]', newDlg).forEach((i) => { i.value = ''; });
    $('[data-role="status"]', newDlg).hidden = true;
    $('[data-role="adv"]', newDlg).open = false;
    updateNew();
  };
  const OPEN = {
    new: () => { resetNew(); open(newDlg); },
    'new-filled': () => {
      resetNew();
      Object.entries({ host: 'example.com', user: 'deploy' }).forEach(([k, v]) => { $(`[name="${k}"]`, newDlg).value = v; });
      $('[data-role="adv"]', newDlg).open = true;
      updateNew();
      open(newDlg);
    },
    'new-error': () => { OPEN['new-filled'](); $('[data-role="status"]', newDlg).hidden = false; },
    edit: () => open(editDlg),
    'save-profile': () => { $('form', saveDlg).reset(); open(saveDlg); $('#dlg-save-name').select(); },
    'cannot-save': () => open(byId('dlg-cannot')),
    'close-tab': () => open(byId('dlg-closetab')),
    'telnet-error': () => open(byId('dlg-telnet')),
    editor: () => { $('[data-role="status"]', editor).hidden = true; open(editor); },
    'editor-error': () => { $('[data-role="status"]', editor).hidden = false; open(editor); },
    'editor-close': () => { open(editor); open(editorClose); },
    'editor-large': () => open(byId('dlg-editor-large')),
    vault: () => open(vault),
    keygen: () => { showKeys(KEY_SEED); openKeygen(); },
  };
  // 供入口和导出脚本切换的几种画面
  const VIEWS = {
    normal: () => setSidebar('normal'),
    loading: () => setSidebar('loading'),
    error: () => setSidebar('error'),
    empty: () => setSidebar('empty'),
    filter: () => setSidebar('filter'),
    saved: () => setSidebar('saved'),
    quick: () => setSidebar('quick'),
    'editor-opening': openRemoteFile,
    keys: () => showKeys(KEY_SEED),
    'keys-empty': () => showKeys([]),
    'menu-bottom': () => {
      // 在靠近底部的档案上右键：菜单向上展开
      setSidebar('normal');
      requestAnimationFrame(() => {
        const last = $$('.sb-item', list).at(-1);
        const r = $('.sb-item-main', last).getBoundingClientRect();
        openProfileMenu(byIdProfile(last.dataset.id), { left: r.left + 48, right: r.left + 48, top: r.bottom - 6, bottom: r.bottom - 6, height: 0 }, false, $('.sb-item-more', last));
      });
    },
    'menu-ftp': () => {
      setSidebar('normal');
      requestAnimationFrame(() => {
        const more = $('.sb-item[data-id="p2"] .sb-item-more');
        openProfileMenu(byIdProfile('p2'), more.getBoundingClientRect(), true, more);
      });
    },
    'menu-move': () => {
      setSidebar('normal');
      requestAnimationFrame(() => {
        const more = $('.sb-item[data-id="p5"] .sb-item-more');
        openProfileMenu(byIdProfile('p5'), more.getBoundingClientRect(), true, more);
        openMove($('[data-act="move"]', menu));
      });
    },
    'menu-groups': () => groupsBtn.click(),
  };
  const RUN = { ...OPEN, ...VIEWS };
  // 新增的几幅画面自己摆放主窗口（文件传输面板、密钥管理面板）；其余入口先把主窗口恢复成终端
  const STAGED = new Set(['editor-opening', 'keys', 'keys-empty', 'keygen']);
  function run(id) {
    if (!STAGED.has(id)) setStage('term');
    RUN[id]?.();
  }
  $$('[data-view]').forEach((button) => button.addEventListener('click', () => run(button.dataset.view)));
  $$('[data-menu-demo]').forEach((button) => button.addEventListener('click', () => RUN[`menu-${button.dataset.menuDemo}`]()));
  $$('[data-open]').forEach((button) => button.addEventListener('click', () => run(button.dataset.open)));
  setSidebar('normal');

  /* ===== 导出图片：?export=入口&accent=配色。画面摆好以后通知导出脚本。 ===== */
  const exportId = params.get('export');
  if (exportId) document.documentElement.classList.add('exporting');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (exportId && RUN[exportId]) RUN[exportId]();
    // 菜单类的画面在下一帧才摆好菜单
    requestAnimationFrame(() => requestAnimationFrame(() => { window.__ready = true; }));
  }));

  // 截图范围：侧栏的画面截侧栏加右边一段终端；对话框的画面截所有打开的对话框（四周各留 48）
  window.__clip = () => {
    const appRect = byId('app').getBoundingClientRect();
    if (exportId === 'quick') return { x: appRect.right - 720, y: appRect.top, width: 720, height: 214 };
    if (exportId === 'saved' || exportId === 'keys' || exportId === 'keys-empty') return { x: appRect.left, y: appRect.top, width: appRect.width, height: appRect.height };
    // 打开远程文件：截文件传输面板和右边的一列按钮
    if (exportId === 'editor-opening') {
      const r = ft.getBoundingClientRect();
      return { x: r.left - 1, y: r.top - 1, width: appRect.right - r.left + 1, height: r.height + 2 };
    }
    if (exportId?.startsWith('menu')) {
      // 菜单的画面：侧栏加上打开着的菜单的范围
      const side = byId('sb').getBoundingClientRect();
      let left = side.left; let top = side.top; let right = side.right + 120; let bottom = side.bottom;
      menus.filter((el) => el.matches(':popover-open')).forEach((el) => {
        const r = el.getBoundingClientRect();
        left = Math.min(left, r.left - 8); top = Math.min(top, r.top - 8);
        right = Math.max(right, r.right + 8); bottom = Math.max(bottom, r.bottom + 8);
      });
      return { x: left, y: top, width: right - left, height: bottom - top };
    }
    if (['normal', 'loading', 'error', 'empty', 'filter'].includes(exportId)) {
      const side = byId('sb').getBoundingClientRect();
      return { x: side.left - 1, y: side.top - 1, width: side.width + 201, height: side.height + 2 };
    }
    let left = Infinity; let top = Infinity; let right = -Infinity; let bottom = -Infinity;
    $$('dialog.dlg[open], dialog.sw[open]').forEach((dlg) => {
      const r = dlg.getBoundingClientRect();
      left = Math.min(left, r.left); top = Math.min(top, r.top);
      right = Math.max(right, r.right); bottom = Math.max(bottom, r.bottom);
    });
    const m = 48;
    left = Math.max(0, left - m); top = Math.max(0, top - m);
    right = Math.min(innerWidth, right + m); bottom = Math.min(innerHeight, bottom + m);
    return { x: left, y: top, width: right - left, height: bottom - top };
  };
})();
