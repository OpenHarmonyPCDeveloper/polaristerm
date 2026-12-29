// 连接状态设计稿的行为。属于设计稿页面，不属于应用的组件。
// 规定见 design/spec.md 第五至七节、第九节、第十节、第十九节。
// 真机的网页内核是 Chromium 132：这里用到的特性它都支持。
(() => {
  'use strict';

  const params = new URLSearchParams(location.search);
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const byId = (id) => document.getElementById(id);
  const ACCENTS = ['graphite', 'midnight', 'onedark', 'dracula', 'nord', 'solarized', 'light'];
  const MAX_ATTEMPTS = 5; // 与应用现在的重试次数相同

  const stage = byId('stage');
  const app = byId('app');
  const tabsEl = byId('tabs');
  const pane = byId('pane');
  const bar = byId('conn-bar');
  const barIcon = byId('conn-icon');
  const barText = byId('conn-text');
  const barActions = byId('conn-actions');
  const term = byId('term');
  const empty = byId('pane-empty');
  const emptyTitle = byId('pane-empty-title');
  const emptyText = byId('pane-empty-text');
  const emptyActions = byId('pane-actions');
  const statusDot = byId('status-dot');
  const statusLeft = byId('status-left');
  const statusSftp = byId('status-sftp');
  const hostsPanel = byId('hosts');
  const hostsList = byId('hosts-list');
  const hostsEmpty = byId('hosts-empty');
  const swHostCount = byId('sw-host-count');
  const toast = byId('toast');
  const toastText = byId('toast-text');
  const toastUndo = byId('toast-undo');
  const log = byId('log');
  const logText = byId('log-text');
  const dlgSsh = byId('dlg-ssh');
  const dlgSshWait = byId('dlg-ssh-wait');
  const dlgKey = byId('dlg-key');
  const sw = byId('sw');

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
  const TERM = {
    remote: 'Last login: Sat Dec 27 08:41:07 2026\n<b>deploy@example.com</b> ~ $ git status --short\n M src/app.ts\n?? notes.md\n<b>deploy@example.com</b> ~ $ █',
    local: '<b>polaris@polaristerm</b> ~ $ █',
  };
  // 已信任的主机：主机（带端口）、算法、指纹、信任的日期。指纹是示例值
  const HOSTS = [
    { key: 'example.com:22', algo: 'ssh-ed25519', fp: 'SHA256:tQd0L3nR8wYxK1vC5mJ9hB2sE7pU4iA6oD1fG8kM2e', date: '2026-12-20' },
    { key: 'db1.example.com:2222', algo: 'rsa-sha2-512', fp: 'SHA256:3rFg8WnQ2zTcY5uJm6Bv1xKe0dHs9LpA7yOi4RkUl', date: '2026-12-18' },
    { key: 'jump.example.com', algo: 'ssh-ed25519', fp: 'SHA256:6mZt1XvK4nPq8wCd3fSh7jRb2gLye9Ua5oIr0NsVh', date: '2026-11-30' },
  ];
  const NEW_KEY = { algo: 'ssh-ed25519', fp: 'SHA256:9kXwP4mT7qLb2VcZ6yHf0RjN3dGa8sEu1oKp5wIiM' };
  let hosts = HOSTS.slice();

  // 连接已断开的原因。text 写在状态条的第二行；detail 是收在「详情」里的原始错误；
  // action 决定状态条里的按钮：reconnect 重新连接、key 核对主机密钥、auth 重新连接（先问密码）
  const REASONS = {
    retry: { text: '已重试 5 次，都没有连上：连接超时', detail: 'connect ETIMEDOUT 203.0.113.10:22', action: 'reconnect' },
    stop: { text: '已停止重连', detail: null, action: 'reconnect' },
    key: { text: '主机密钥与之前信任的不一致，连接已停止', detail: null, action: 'key' },
    auth: { text: '登录没有通过：用户名或密码可能已更改', detail: 'Permission denied (publickey,password).', action: 'auth' },
  };
  // 页签的辅助名称里对状态的叫法
  const SPOKEN = { online: '已连接', reconnecting: '正在重连', offline: '连接已断开', idle: '未连接', local: '本地终端', connecting: '正在连接' };

  /* ===== 页签 ===== */
  // state: online 已连接 | reconnecting 重连中 | offline 连接已断开 | idle 未连接（恢复出来的远程页签）| connecting 正在连接 | local 本地终端
  const sshTab = (state, extra = {}) => ({ id: 'example', title: 'example.com', kind: 'ssh', state, attempt: 0, reason: null, ...extra });
  const localTab = () => ({ id: 'local', title: '本地', kind: 'local', state: 'local' });
  let tabs = [];
  let selected = null;

  function dotState(t) {
    if (t.kind === 'local') return 'idle';
    return t.state;
  }

  function tabEl(t) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'app-tab';
    b.id = `tab-${t.id}`;
    b.dataset.id = t.id;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(t.id === selected));
    const dot = document.createElement('span');
    dot.className = 'tab-dot';
    dot.dataset.state = dotState(t);
    dot.setAttribute('aria-hidden', 'true');
    b.append(dot, document.createTextNode(t.title));
    // 分屏的页签在标题后面写窗格数
    if (t.panes > 1) {
      const n = document.createElement('span');
      n.className = 'tab-n';
      n.setAttribute('aria-hidden', 'true');
      n.textContent = String(t.panes);
      b.append(n);
    }
    const spoken = SPOKEN[t.state];
    b.setAttribute('aria-label', `${t.title}，${spoken}`);
    b.title = `${t.title} · ${spoken}`;
    b.addEventListener('click', () => { selected = t.id; render(); });
    return b;
  }

  function addLine(text) {
    const p = document.createElement('p');
    p.textContent = text;
    barText.append(p);
  }

  function addButton(label, style, handler) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn btn--${style}`;
    b.textContent = label;
    b.addEventListener('click', handler);
    barActions.append(b);
    return b;
  }

  function addDetails(text) {
    const d = document.createElement('details');
    d.className = 'dlg-more';
    const s = document.createElement('summary');
    s.textContent = '详情';
    const pre = document.createElement('pre');
    pre.textContent = text;
    d.append(s, pre);
    barText.append(d);
  }

  /* ===== 终端区域 ===== */
  function renderBar(t) {
    const needsBar = t.kind === 'ssh' && ['reconnecting', 'offline', 'connecting'].includes(t.state);
    // 焦点原来在这个终端里或状态条里时，重画以后移到状态条的第一个按钮上（终端已经不能输入）
    const focusFollows = pane.contains(document.activeElement);
    // 焦点原来在状态条里、状态条要收起时，回到终端（还没有连接的页签回到「连接」按钮）
    const focusReturns = bar.contains(document.activeElement);
    bar.hidden = !needsBar;
    if (!needsBar) return focusReturns;
    bar.className = 'conn-bar';
    bar.removeAttribute('role');
    barIcon.replaceChildren();
    barText.replaceChildren();
    barActions.replaceChildren();
    if (t.state === 'reconnecting') {
      bar.classList.add('conn-bar--warning');
      bar.setAttribute('role', 'status');
      barIcon.innerHTML = '<span class="spin" aria-hidden="true"></span>';
      addLine(`连接已断开，正在重连（第 ${t.attempt} 次）`);
      addLine(`最多重试 ${MAX_ATTEMPTS} 次，连上后自动继续`);
      addButton('立即重连', 'secondary', () => reconnect(t));
      addButton('放弃', 'secondary', () => { t.state = 'offline'; t.reason = 'stop'; render(); note('已停止重连'); });
    } else if (t.state === 'connecting') {
      bar.classList.add('conn-bar--info');
      bar.setAttribute('role', 'status');
      barIcon.innerHTML = '<span class="spin" aria-hidden="true"></span>';
      addLine(`正在连接 ${t.title}…`);
      addButton('取消', 'secondary', () => { t.state = 'idle'; render(); note('已取消连接'); });
    } else {
      const r = REASONS[t.reason];
      bar.classList.add('conn-bar--danger');
      bar.setAttribute('role', 'alert');
      barIcon.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-x-circle"/></svg>';
      addLine('连接已断开');
      addLine(r.text);
      if (r.detail) addDetails(r.detail);
      if (r.action === 'key') addButton('核对主机密钥', 'primary', () => openKeyDialog('reconnect'));
      else addButton('重新连接', 'primary', () => startReconnect(t));
    }
    if (focusFollows) requestAnimationFrame(() => $('button', barActions)?.focus());
    return false;
  }

  function renderPane(t) {
    pane.setAttribute('aria-labelledby', `tab-${t.id}`);
    const focusReturns = renderBar(t);
    const isEmpty = t.kind === 'ssh' && t.state === 'idle';
    empty.hidden = !isEmpty;
    term.hidden = isEmpty;
    if (isEmpty) {
      emptyTitle.textContent = `还没有连接到 ${t.title}`;
      emptyText.textContent = '连接后在这里继续上次的操作';
      emptyActions.replaceChildren();
      const connect = document.createElement('button');
      connect.type = 'button';
      connect.className = 'btn btn--primary';
      connect.textContent = '连接';
      connect.addEventListener('click', () => {
        t.state = 'connecting';
        render();
        later(() => { t.state = 'online'; render(); }, 1200);
      });
      const local = document.createElement('button');
      local.type = 'button';
      local.className = 'btn btn--secondary';
      local.textContent = '本地终端';
      local.addEventListener('click', () => note('在这个窗格里打开本地终端'));
      emptyActions.append(connect, local);
      if (focusReturns) requestAnimationFrame(() => connect.focus());
      return;
    }
    term.innerHTML = t.kind === 'local' ? TERM.local : TERM.remote;
    term.setAttribute('aria-label', t.kind === 'local' ? '本地终端' : `终端，${t.title}`);
    if (focusReturns) requestAnimationFrame(() => term.focus());
  }

  function renderStatus(t) {
    statusDot.dataset.state = dotState(t);
    statusLeft.textContent = t.kind === 'local' ? '本地 · 1 页签' : `SSH ${t.title} · 1 页签`;
    // 只有连接着的时候才写「SFTP 就绪」
    statusSftp.hidden = !(t.kind === 'ssh' && t.state === 'online');
  }

  function render() {
    const spacer = document.createElement('span');
    spacer.className = 'spacer';
    const quick = document.createElement('span');
    quick.className = 'qc-input--static';
    quick.setAttribute('aria-hidden', 'true');
    quick.textContent = 'ssh://user@host:port';
    tabsEl.replaceChildren(...tabs.map(tabEl), spacer, quick);
    const active = tabs.find((t) => t.id === selected) || tabs[0];
    if (active) {
      selected = active.id;
      renderPane(active);
      renderStatus(active);
    }
  }

  /* ===== 重连的几个过程（演示用，用定时器模拟） ===== */
  const timers = new Set();
  function later(fn, ms) {
    const t = setTimeout(() => { timers.delete(t); fn(); }, ms);
    timers.add(t);
    return t;
  }
  function clearTimers() {
    timers.forEach(clearTimeout);
    timers.clear();
  }

  function reconnect(t) {
    t.state = 'reconnecting';
    t.attempt = 1;
    render();
    later(() => {
      // 主机密钥不一致时重连会立刻停止，原因不变
      if (t.reason === 'key') { t.state = 'offline'; render(); return; }
      t.state = 'online';
      t.reason = null;
      render();
      showToast('已重新连接');
    }, 900);
  }

  // 登录没有通过时，「重新连接」先问密码；其余原因直接重连
  function startReconnect(t) {
    if (t.state === 'offline' && REASONS[t.reason].action === 'auth') askPassword(t);
    else reconnect(t);
  }

  function askPassword(t) {
    dlgSshWait.hidden = true;
    dlgSsh.returnValue = '';
    dlgSsh.showModal();
    dlgSsh.addEventListener('close', function onClosed() {
      dlgSsh.removeEventListener('close', onClosed);
      if (dlgSsh.returnValue === 'connect') reconnect(t);
    });
  }

  /* ===== 操作回执 ===== */
  let toastTimer = null;
  let undoAction = null;
  function showToast(text, { undo = null, ms = 3000 } = {}) {
    clearTimeout(toastTimer);
    toastText.textContent = text;
    toastUndo.hidden = !undo;
    undoAction = undo;
    toast.hidden = false;
    toastTimer = setTimeout(hideToast, ms);
  }
  function hideToast() {
    // 焦点在回执里时不自动消失，等焦点离开
    if (toast.contains(document.activeElement)) {
      toast.addEventListener('focusout', (e) => { if (!toast.contains(e.relatedTarget)) { toast.hidden = true; } }, { once: true });
      return;
    }
    toast.hidden = true;
  }
  toastUndo.addEventListener('click', () => {
    const action = undoAction;
    toast.hidden = true;
    clearTimeout(toastTimer);
    action?.();
  });
  byId('toast-close').addEventListener('click', () => { clearTimeout(toastTimer); toast.hidden = true; });

  /* ===== 已信任的主机 ===== */
  function renderHosts() {
    hostsList.replaceChildren(...hosts.map((h) => {
      const li = document.createElement('li');
      li.className = 'host-item';
      const r1 = document.createElement('div');
      r1.className = 'host-r1';
      const name = document.createElement('span');
      name.className = 'host-name';
      name.textContent = h.key;
      name.title = h.key;
      const algo = document.createElement('span');
      algo.className = 'host-algo';
      algo.textContent = h.algo;
      r1.append(name, algo);
      const fp = document.createElement('div');
      fp.className = 'host-fp';
      fp.textContent = h.fp;
      const r2 = document.createElement('div');
      r2.className = 'host-r2';
      const time = document.createElement('span');
      time.className = 'host-time';
      time.textContent = `信任于 ${h.date}`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn--secondary';
      remove.textContent = '移除';
      remove.setAttribute('aria-label', `移除 ${h.key}`);
      remove.addEventListener('click', () => {
        const index = hosts.indexOf(h);
        hosts = hosts.filter((x) => x !== h);
        renderHosts();
        note(`已移除 ${h.key}`);
        showToast(`已移除 ${h.key}`, { undo: () => { hosts.splice(index, 0, h); renderHosts(); note(`已撤销移除 ${h.key}`); }, ms: 10000 });
        // 焦点原来在「移除」上，这一条已经不在了：移到面板的关闭按钮
        byId('hosts-close').focus();
      });
      r2.append(time, remove);
      li.append(r1, fp, r2);
      return li;
    }));
    hostsEmpty.hidden = hosts.length > 0;
    hostsList.hidden = hosts.length === 0;
    swHostCount.textContent = hosts.length ? `${hosts.length} 台` : '没有';
  }

  function setHostsPanel(open) {
    hostsPanel.hidden = !open;
    app.classList.toggle('app--hosts', open);
  }

  byId('hosts-close').addEventListener('click', () => { setHostsPanel(false); note('已关闭「已信任的主机」'); });
  byId('sw-manage').addEventListener('click', () => {
    sw.close('manage');
    setHostsPanel(true);
    // 从设置窗口过来：焦点移到面板的关闭按钮
    byId('hosts-close').focus();
  });
  byId('sw-close').addEventListener('click', () => sw.close('close'));

  /* ===== 对话框 ===== */
  // 关闭的方式按 data-dismiss：none 点遮罩不作应答（授权类）；keep 有未保存的输入时点遮罩不关闭。
  // 关闭后读 returnValue 判断选了哪个按钮，读完清空（Esc 关闭时浏览器不一定清空上一次的值）。
  function wireDialog(dlg) {
    const mode = dlg.dataset.dismiss;
    const outside = (e) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dlg.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
    dlg.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e)) {
        if (mode === 'keep') note('有还没有提交的输入，点遮罩不关闭；要放弃请点「取消」');
        else if (mode === 'close') dlg.close('dismiss');
      }
      pressedOutside = false;
    });
    dlg.addEventListener('cancel', (event) => {
      // Esc 等同于「取消」；设置窗口直接关闭
      event.preventDefault();
      dlg.close(dlg === sw ? 'close' : 'cancel');
    });
    $$('[data-close]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close('cancel')));
  }
  $$('dialog').forEach(wireDialog);

  // 「主机密钥已更改」的两种进入方式：连接时（密码框还开着）与重连后（从状态条的按钮进入）
  let keyFlow = null;
  function openKeyDialog(flow) {
    keyFlow = flow;
    // 压在密码框上面时往下挪一点，设计稿里两个对话框都看得见
    dlgKey.classList.toggle('is-stacked', flow === 'first');
    dlgKey.returnValue = '';
    dlgKey.showModal();
  }
  dlgKey.addEventListener('close', () => {
    const value = dlgKey.returnValue;
    dlgKey.returnValue = '';
    // 换画面时由 run() 直接收起对话框，不算一次选择
    if (keyFlow === null) return;
    const t = tabs.find((x) => x.id === 'example');
    if (value === 'trust') {
      const h = hosts.find((x) => x.key === 'example.com:22');
      if (h) Object.assign(h, NEW_KEY, { date: '2026-12-27' });
      else hosts.unshift({ key: 'example.com:22', ...NEW_KEY, date: '2026-12-27' });
      renderHosts();
      note('已信任新的密钥，继续连接');
      if (keyFlow === 'first') dlgSsh.close('connect');
      else if (t) reconnect(t);
    } else {
      note('没有信任新的密钥，连接已取消');
      if (keyFlow === 'first') dlgSsh.close('cancel');
    }
    keyFlow = null;
  });

  /* ===== 入口 ===== */
  const VIEWS = {
    connected: () => { tabs = [sshTab('online')]; selected = 'example'; },
    reconnecting: () => { tabs = [sshTab('reconnecting', { attempt: 3 })]; selected = 'example'; },
    reconnected: () => { tabs = [sshTab('online')]; selected = 'example'; },
    'ended-retry': () => { tabs = [sshTab('offline', { reason: 'retry' })]; selected = 'example'; },
    'ended-stop': () => { tabs = [sshTab('offline', { reason: 'stop' })]; selected = 'example'; },
    'ended-key': () => { tabs = [sshTab('offline', { reason: 'key' })]; selected = 'example'; },
    'ended-auth': () => { tabs = [sshTab('offline', { reason: 'auth' })]; selected = 'example'; },
    restored: () => { tabs = [sshTab('idle')]; selected = 'example'; },
    dots: () => {
      tabs = [
        { id: 'a', title: 'example.com', kind: 'ssh', state: 'online' },
        { id: 'b', title: 'db1.example.com', kind: 'ssh', state: 'reconnecting', attempt: 3 },
        { id: 'c', title: 'jump.example.com', kind: 'ssh', state: 'offline', reason: 'retry' },
        { id: 'd', title: 'build.example.com', kind: 'ssh', state: 'idle' },
        { id: 'e', title: 'logs.example.com', kind: 'ssh', state: 'online', panes: 2 },
        localTab(),
      ];
      selected = 'a';
    },
    'key-first': () => {
      tabs = [localTab(), sshTab('idle')];
      selected = 'local';
      dlgSshWait.hidden = false;
      dlgSsh.returnValue = '';
      dlgSsh.showModal();
      openKeyDialog('first');
    },
    'key-reconnect': () => {
      tabs = [sshTab('offline', { reason: 'key' })];
      selected = 'example';
      openKeyDialog('reconnect');
    },
    settings: () => { tabs = [sshTab('online')]; selected = 'example'; },
    hosts: () => { hosts = HOSTS.slice(); tabs = [sshTab('online')]; selected = 'example'; setHostsPanel(true); },
    'hosts-empty': () => { hosts = []; tabs = [sshTab('online')]; selected = 'example'; setHostsPanel(true); },
    'host-removed': () => {
      hosts = HOSTS.slice(1);
      tabs = [sshTab('online')];
      selected = 'example';
      setHostsPanel(true);
    },
  };
  function run(id) {
    clearTimers();
    // 换画面以前先收起上一个画面留下的窗口、面板和回执
    keyFlow = null;
    [dlgSsh, dlgKey, sw].forEach((d) => { if (d.open) { d.returnValue = ''; d.close(); } });
    setHostsPanel(false);
    toast.hidden = true;
    clearTimeout(toastTimer);
    VIEWS[id]?.();
    render();
    renderHosts();
    if (id === 'reconnected') showToast('已重新连接');
    if (id === 'host-removed') {
      showToast(`已移除 ${HOSTS[0].key}`, { undo: () => { hosts = HOSTS.slice(); renderHosts(); note('已撤销移除'); }, ms: 10000 });
    }
    if (id === 'settings') sw.showModal();
  }
  $$('[data-view]').forEach((button) => button.addEventListener('click', () => run(button.dataset.view)));

  /* ===== 导出图片：?export=入口&accent=配色。画面摆好以后通知导出脚本。 ===== */
  const exportId = params.get('export');
  if (exportId) document.documentElement.classList.add('exporting');
  // 只截状态条的图片用窄一些的窗口，按钮离文字近，看得清
  if (exportId?.endsWith('-crop')) app.style.width = '820px';
  // 只截对话框的图片里不画应用窗口：遮罩是半透明的，后面的终端文字会透出来
  if (exportId === 'settings' || exportId === 'key-first' || exportId === 'key-reconnect') app.style.visibility = 'hidden';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (exportId) run(exportId.replace(/-(crop|pane|toast|panel)$/, ''));
    requestAnimationFrame(() => requestAnimationFrame(() => { window.__ready = true; }));
  }));

  // 截图范围：整窗画面截应用窗口；-crop 的画面只截页签栏和状态条；对话框截所有打开的窗口（四周各留 48）
  window.__clip = () => {
    const r = app.getBoundingClientRect();
    if (exportId === 'dots') return { x: r.left, y: r.top, width: r.width, height: 72 };
    if (exportId.endsWith('-crop')) return { x: r.left, y: r.top + 36, width: r.width, height: 36 + 96 };
    // -pane、-panel、-toast 的画面只截一处：页签里的引导、右侧的面板、窗口底部居中的回执
    const around = (el, m) => { const b = el.getBoundingClientRect(); return { x: b.left - m, y: b.top - m, width: b.width + m * 2, height: b.height + m * 2 }; };
    if (exportId === 'restored-pane') {
      // empty 占满整个页签，这里只截居中的三行
      const boxes = [emptyTitle, emptyText, emptyActions].map((el) => el.getBoundingClientRect());
      const m = 36;
      const left = Math.min(...boxes.map((b) => b.left)) - m;
      const right = Math.max(...boxes.map((b) => b.right)) + m;
      const top = Math.min(...boxes.map((b) => b.top)) - m;
      const bottom = Math.max(...boxes.map((b) => b.bottom)) + m;
      return { x: left, y: top, width: right - left, height: bottom - top };
    }
    if (exportId === 'hosts-panel') return around(hostsPanel, 0);
    if (exportId.endsWith('-toast')) { const w = 640; return { x: r.left + (r.width - w) / 2, y: r.bottom - 132, width: w, height: 132 }; }
    if (exportId === 'settings') {
      const s = sw.getBoundingClientRect();
      const m = 24;
      return { x: s.left - m, y: s.top - m, width: s.width + m * 2, height: s.height + m * 2 };
    }
    if (dlgKey.open) {
      let left = Infinity; let top = Infinity; let right = -Infinity; let bottom = -Infinity;
      $$('dialog[open]').forEach((d) => {
        const b = d.getBoundingClientRect();
        left = Math.min(left, b.left); top = Math.min(top, b.top);
        right = Math.max(right, b.right); bottom = Math.max(bottom, b.bottom);
      });
      const m = 48;
      left = Math.max(0, left - m); top = Math.max(0, top - m);
      right = Math.min(innerWidth, right + m); bottom = Math.min(innerHeight, bottom + m);
      return { x: left, y: top, width: right - left, height: bottom - top };
    }
    return { x: r.left - 1, y: r.top - 1, width: r.width + 2, height: r.height + 2 };
  };
})();
