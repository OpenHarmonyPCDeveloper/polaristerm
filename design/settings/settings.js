// 设置窗口设计稿的行为（「通用」分区）。属于设计稿页面，不属于应用的组件。
// 规定见 design/spec.md 第四、五、九节。
(() => {
  'use strict';

  const params = new URLSearchParams(location.search);
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const byId = (id) => document.getElementById(id);
  const ACCENTS = ['graphite', 'midnight', 'onedark', 'dracula', 'nord', 'solarized', 'light'];
  const EXPORTING = params.has('export');

  const stage = byId('stage');
  const win = byId('settings');
  const openBtn = byId('ctl-open');
  const logText = byId('log-text');
  const live = byId('live');
  const pane = byId('pane');
  const paneTitle = byId('pane-title');
  const paneGeneral = byId('pane-general');
  const paneOther = byId('pane-other');
  const paneNote = byId('pane-note-text');
  const nav = byId('nav');
  const tabs = $$('.tab');

  function log(text) { logText.textContent = text; }

  /* 读屏软件的播报：播报区一直留在页面里，文字晚一点再写入，才会被读到 */
  let liveTimer = 0;
  function announce(text) {
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { live.textContent = text; }, 60);
  }

  /* ===== 配色、字号、缩放 ===== */
  function setAccent(id) {
    if (!ACCENTS.includes(id)) id = 'graphite';
    document.documentElement.dataset.accent = id;
    $$('[data-accent-pick]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.accentPick === id)));
  }
  $$('[data-accent-pick]').forEach((b) => b.addEventListener('click', () => setAccent(b.dataset.accentPick)));

  function setScale(mode) {
    win.dataset.scale = mode === 'now' ? 'now' : 'spec';
    byId('ctl-scale').value = win.dataset.scale;
  }
  byId('ctl-scale').addEventListener('change', (e) => setScale(e.target.value));

  function setZoom(percent) {
    document.documentElement.style.fontSize = `${(16 * Number(percent)) / 100}px`;
    byId('ctl-zoom').value = String(percent);
  }
  byId('ctl-zoom').addEventListener('change', (e) => setZoom(e.target.value));

  /* ===== 分区的列表：选中跟随焦点，上下键、Home、End 移动；只有选中的分区在 Tab 的顺序里 ===== */
  let current = byId('tab-general');
  function select(tab, moveFocus) {
    current = tab;
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    const name = tab.querySelector('span').textContent;
    paneTitle.textContent = name;
    pane.setAttribute('aria-labelledby', tab.id);
    const isGeneral = tab.id === 'tab-general';
    paneGeneral.hidden = !isGeneral;
    paneOther.hidden = isGeneral;
    if (!isGeneral) paneNote.textContent = `「${name}」分区还没有画。行、开关、分段选项和各种状态的样子与「通用」分区相同。`;
    if (moveFocus) tab.focus();
  }
  nav.addEventListener('click', (event) => {
    const tab = event.target.closest('.tab');
    if (tab) select(tab, false);
  });
  nav.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    let next = null;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    select(tabs[next], true);
  });

  /* ===== SSH 服务 =====
     只有一项设置：打开后立即启动，之后随应用一起启动。名称下面显示真实的状态。 */
  const BIND_TEXT = {
    local: '只有本机上的程序可以连入',
    lan: '同一局域网内的设备可以连入',
    all: '所有设备都能连入，包括来自公网的连接',
  };
  const sshRows = byId('ssh-rows');
  const sshOn = byId('ssh-on');
  const sshDesc = byId('ssh-desc');
  const bindInputs = $$('input[name="bind"]');
  const bindDesc = byId('bind-desc');
  const port = byId('port');
  const portDesc = byId('port-desc');
  const portError = byId('port-error');
  const portSaved = byId('port-saved');
  const loadError = byId('load-error');

  // running 运行中 | off 未运行 | starting 正在启动 | failed 启动失败 | loading 正在读取 | error 读取失败
  let sshState = 'running';
  let conflictPort = null;   // 被别的程序占着的端口（演示「启动失败」）
  let savedPort = 2222;
  let portPending = false;   // 服务开着的时候改了端口：重新打开服务才生效
  let startTimer = 0;
  let loadTimer = 0;
  let savedTimer = 0;

  const bind = () => (bindInputs.find((radio) => radio.checked) || {}).value;
  const serviceOn = () => sshState === 'running' || sshState === 'starting' || sshState === 'failed';

  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#${name}`);
    svg.append(use);
    return svg;
  }
  function spinner() {
    const span = document.createElement('span');
    span.className = 'spin';
    span.setAttribute('aria-hidden', 'true');
    return span;
  }
  function link(text, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'row-link';
    button.textContent = text;
    button.addEventListener('click', onClick);
    return button;
  }
  // 「详情」：原始的错误信息默认收起
  function details(rawText) {
    const more = document.createElement('p');
    more.className = 'row-more';
    more.hidden = true;
    more.textContent = rawText;
    const toggle = link('详情', () => {
      more.hidden = !more.hidden;
      toggle.textContent = more.hidden ? '详情' : '收起';
    });
    return [toggle, more];
  }

  function renderPortNote() {
    portDesc.classList.toggle('row-desc--info', portPending);
    portDesc.textContent = portPending ? '新的端口在重新打开 SSH 服务后生效' : '其他设备通过这个端口连入';
  }

  function renderSsh() {
    const loading = sshState === 'loading';
    const unavailable = sshState === 'error';
    sshRows.setAttribute('aria-busy', String(loading));
    if (loading) sshRows.setAttribute('aria-hidden', 'true');
    else sshRows.removeAttribute('aria-hidden');
    sshRows.inert = loading || unavailable;
    $$('.switch, .seg input, .input', sshRows).forEach((control) => { control.disabled = loading || unavailable; });
    sshRows.classList.toggle('is-unavailable', unavailable);
    loadError.hidden = !unavailable;
    sshOn.checked = serviceOn();
    // 读不到设置时不显示任何状态：分段选项都不选，端口留空；读到以后恢复
    if (unavailable) {
      bindInputs.forEach((radio) => { radio.checked = false; });
      port.value = '';
    } else {
      if (!bindInputs.some((radio) => radio.checked)) bindInputs.forEach((radio) => { radio.checked = radio.value === 'lan'; });
      if (port.value === '') port.value = String(savedPort);
    }

    sshDesc.className = 'row-desc';
    sshDesc.replaceChildren();
    if (loading) {
      sshDesc.textContent = '正在读取…';
    } else if (unavailable) {
      sshDesc.textContent = '暂时读不到这项设置';
    } else if (sshState === 'running') {
      const state = document.createElement('span');
      state.className = 'state';
      const dot = document.createElement('i');
      dot.className = 'dot';
      dot.setAttribute('aria-hidden', 'true');
      state.append(dot, '运行中');
      sshDesc.append(state, `，${BIND_TEXT[bind()]}`);
    } else if (sshState === 'starting') {
      const state = document.createElement('span');
      state.className = 'state';
      state.append(spinner(), '正在启动…');
      sshDesc.append(state);
    } else if (sshState === 'failed') {
      sshDesc.classList.add('row-desc--danger');
      sshDesc.append(icon('i-alert'), `启动失败：端口 ${port.value} 已被占用。换一个端口，或关闭 SSH 服务后再打开`);
      const [toggle, more] = details(`listen EADDRINUSE: address already in use 0.0.0.0:${port.value}`);
      sshDesc.append(toggle, more);
    } else {
      sshDesc.textContent = '未运行。打开后，其他设备可以通过 SSH 连入本机';
    }
    renderPortNote();
  }

  function renderBind() {
    const chosen = bind();
    const all = chosen === 'all';
    bindDesc.classList.toggle('row-desc--warning', all);
    bindDesc.textContent = BIND_TEXT[chosen] || '暂时读不到这项设置';
  }

  function startService() {
    sshState = 'starting';
    renderSsh();
    announce('正在启动 SSH 服务');
    startTimer = setTimeout(() => {
      const failed = conflictPort !== null && Number(port.value) === conflictPort;
      sshState = failed ? 'failed' : 'running';
      if (!failed) portPending = false;
      renderSsh();
      announce(failed ? 'SSH 服务启动失败，端口已被占用' : 'SSH 服务运行中');
    }, 700);
  }

  sshOn.addEventListener('change', () => {
    if (sshOn.checked) {
      startService();
      return;
    }
    clearTimeout(startTimer);
    sshState = 'off';
    portPending = false;
    renderSsh();
    announce('SSH 服务已关闭');
  });

  bindInputs.forEach((radio) => radio.addEventListener('change', () => {
    renderSsh();
    renderBind();
    announce(`允许连入的设备：${radio.labels[0].textContent}。${BIND_TEXT[radio.value]}`);
  }));

  /* 端口：离开输入框时才提示错误；输入过程中错误随着修正消失 */
  function syncPortError() {
    const shown = port.matches(':user-invalid');
    portError.hidden = !shown;
    portDesc.hidden = shown;
    port.setAttribute('aria-invalid', String(shown));
    port.setAttribute('aria-describedby', shown ? 'port-desc port-error' : 'port-desc');
  }
  ['input', 'change', 'blur', 'invalid'].forEach((type) => port.addEventListener(type, syncPortError));

  port.addEventListener('change', () => {
    if (port.matches(':user-invalid')) {
      announce('端口无效。端口在 1 到 65535 之间');
      return;
    }
    const value = Number(port.value);
    if (value === savedPort) return;
    savedPort = value;
    if (serviceOn()) portPending = true;
    renderPortNote();
    portSaved.hidden = false;
    announce(`端口已改为 ${value}`);
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { portSaved.hidden = true; }, 3000);
  });

  /* 读取失败：重试 */
  byId('load-retry').addEventListener('click', () => {
    sshState = 'loading';
    renderSsh();
    announce('正在读取 SSH 设置');
    loadTimer = setTimeout(() => {
      sshState = 'running';
      conflictPort = null;
      renderSsh();
      announce('SSH 设置已读取');
    }, 900);
  });
  byId('load-more').addEventListener('click', (event) => {
    const text = byId('load-more-text');
    text.hidden = !text.hidden;
    event.currentTarget.setAttribute('aria-expanded', String(!text.hidden));
  });

  /* ===== 更新：结果固定写在名称下面，按钮留在原位 ===== */
  const updateBtn = byId('update-check');
  const updateDesc = byId('update-desc');
  // idle | checking | latest | new | failed
  let updateState = 'idle';
  let updateResult = 'latest';
  let updateTimer = 0;

  function setUpdateButton(text, onClick) {
    updateBtn.className = 'btn btn--secondary';
    updateBtn.disabled = false;
    updateBtn.removeAttribute('aria-busy');
    updateBtn.replaceChildren(text);
    updateBtn.onclick = onClick || null;
  }

  function renderUpdate() {
    updateDesc.className = 'row-desc';
    updateDesc.replaceChildren();
    if (updateState === 'checking') {
      updateDesc.append(spinner(), '正在检查…');
      updateBtn.className = 'btn btn--secondary btn--busy';
      updateBtn.disabled = true;
      updateBtn.setAttribute('aria-busy', 'true');
      updateBtn.replaceChildren(spinner(), '正在检查');
      updateBtn.onclick = null;
    } else if (updateState === 'latest') {
      updateDesc.append(icon('i-check'), '已是最新版本');
      setUpdateButton('检查更新', checkUpdate);
    } else if (updateState === 'new') {
      updateDesc.classList.add('row-desc--warning');
      updateDesc.append('发现新版本 1.1.0，当前 1.0.0', link('重新检查', checkUpdate));
      setUpdateButtonWithIcon('前往下载', 'i-external', () => {
        announce('演示：这里会打开下载页面');
        log('演示：在应用里，「前往下载」会打开发布页面。');
      });
    } else if (updateState === 'failed') {
      updateDesc.classList.add('row-desc--danger');
      updateDesc.append(icon('i-alert'), '检查失败：连接超时，请稍后重试');
      const [toggle, more] = details('timeout');
      updateDesc.append(toggle, more);
      setUpdateButton('重试', checkUpdate);
    } else {
      updateDesc.textContent = 'PolarisTerm 1.0.0';
      setUpdateButton('检查更新', checkUpdate);
    }
  }

  function setUpdateButtonWithIcon(text, iconName, onClick) {
    setUpdateButton(text, onClick);
    updateBtn.prepend(icon(iconName));
  }

  function checkUpdate() {
    updateState = 'checking';
    renderUpdate();
    announce('正在检查更新');
    updateTimer = setTimeout(() => {
      updateState = updateResult;
      renderUpdate();
      announce(updateState === 'new' ? '发现新版本 1.1.0' : updateState === 'failed' ? '检查更新失败：连接超时' : '已是最新版本');
    }, 900);
  }

  byId('ctl-update').addEventListener('change', (event) => { updateResult = event.target.value; });

  byId('close-confirm').addEventListener('change', (event) => {
    announce(`关闭页签前确认：${event.target.checked ? '打开' : '关闭'}`);
  });

  /* ===== 打开时的状态（操作区里选的，或网址参数里给的） ===== */
  function applyScenario() {
    const wanted = params.get('state') || $('input[name="ctl-ssh"]:checked').value;
    conflictPort = wanted === 'failed' ? 2222 : null;
    sshState = wanted === 'failed' ? 'failed' : wanted;
    clearTimeout(loadTimer);
    if (sshState === 'loading' && !EXPORTING) {
      loadTimer = setTimeout(() => { sshState = 'running'; renderSsh(); announce('SSH 设置已读取'); }, 1600);
    }
    const bindWanted = params.get('bind');
    if (bindWanted && BIND_TEXT[bindWanted]) bindInputs.forEach((radio) => { radio.checked = radio.value === bindWanted; });
    port.value = params.get('portValue') || '2222';
    savedPort = Number(port.value);
    portPending = false;
    portSaved.hidden = true;
    renderSsh();
    renderBind();
    syncPortError();

    const updateWanted = params.get('update') || 'idle';
    updateState = updateWanted;
    updateResult = byId('ctl-update').value;
    renderUpdate();
  }

  /* ===== 打开与关闭 ===== */
  function open() {
    applyScenario();
    if (!win.open) win.showModal();
    // 打开后焦点落在选中的分区上
    select(current, true);
    const focusTarget = {
      nav: () => current,
      switch: () => sshOn,
      option: () => bindInputs.find((radio) => radio.checked),
      input: () => port,
      button: () => updateBtn,
      close: () => byId('win-close'),
    };
    const wanted = params.get('focus');
    if (wanted && focusTarget[wanted]) focusTarget[wanted]().focus();
    // 导出图片时没有指定焦点：去掉焦点环，画面就是鼠标点开后的样子
    else if (EXPORTING) document.activeElement.blur();
    log('设置窗口已打开。');
  }
  openBtn.addEventListener('click', open);
  byId('win-close').addEventListener('click', () => win.close('close'));
  win.addEventListener('close', () => {
    clearTimeout(startTimer);
    clearTimeout(loadTimer);
    clearTimeout(updateTimer);
    clearTimeout(savedTimer);
    log(`设置窗口已关闭（${sshState === 'running' ? 'SSH 服务运行中' : sshDesc.textContent}）。`);
  });

  /* ===== 初始化 ===== */
  setAccent(params.get('accent') || 'graphite');
  setScale(params.get('scale') || 'spec');
  setZoom(params.get('zoom') || '100');
  if (EXPORTING) document.body.classList.add('exporting');

  window.__clip = () => {
    const rect = win.getBoundingClientRect();
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  };
  // 只截「更新」一行（比较两种产品名时用）
  window.__clipRow = () => {
    const rect = updateBtn.closest('.row').getBoundingClientRect();
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  };
  if (params.has('export') || params.get('open') === '1') {
    open();
  }
  document.fonts.ready.then(() => { window.__ready = true; });
})();
