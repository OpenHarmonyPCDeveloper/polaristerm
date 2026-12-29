// Runner 工作台设计稿的行为。属于设计稿页面，不属于应用的组件。
// 规定见 design/spec.md 第二至七节、第九节、第十节、第十五节、第十六节。
// 真机的网页内核是 Chromium 132：页签和菜单的方向键导航、提示都要自己写（内置写法要更新的内核）。
(() => {
  'use strict';

  const params = new URLSearchParams(location.search);
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const byId = (id) => document.getElementById(id);
  const ACCENTS = ['graphite', 'midnight', 'onedark', 'dracula', 'nord', 'solarized', 'light'];
  const M = 8; // 菜单与窗口边缘的最小距离
  const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const stage = byId('stage');
  const log = byId('log');
  const logText = byId('log-text');
  const tip = byId('tip');
  const menu = byId('menu');
  const form = byId('set-form');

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
  const SUB_CONTROL = 'polaris-1897 · 控制面 · <span class="dlg-mono">ci.example.com</span>';
  const JOB_RUN = { wf: 'build', id: '#7f3a9c21', step: '4/5 · 测试', start: '17:39:15' };
  const JOB_LINT = { wf: 'lint', id: '#5d2e8f10', step: '2/3 · 检查', start: '17:40:02' };
  const LAST_OK = { wf: 'build', id: '#a1b2c3d4', result: 'ok', when: ' · 17:34–17:36' };
  const LAST_FAIL = { wf: 'build', id: '#9c0d1e2f', result: 'fail', when: ' · 17:31–17:32' };
  const STEPS = {
    done: [['检出', 'done', '1 秒'], ['安装依赖', 'done', '4 秒'], ['编译', 'done', '2 分 42 秒'], ['测试', 'done', '48 秒'], ['打包', 'done', '9 秒']],
    running: [['检出', 'done', '1 秒'], ['安装依赖', 'done', '4 秒'], ['编译', 'done', '2 分 42 秒'], ['测试', 'running', '3:56'], ['打包', 'pending', '']],
    failed: [['检出', 'done', '1 秒'], ['安装依赖', 'done', '4 秒'], ['编译', 'done', '1 分 22 秒'], ['测试', 'failed', '5 秒'], ['打包', 'pending', '没有执行']],
  };
  // 右侧栏「运行」一栏的项：[名称, 值, 样式]，样式 mono 用等宽字体，ok / fail 是结果的颜色
  const ROWS = {
    last: [['来源', '控制面'], ['工作流', 'build'], ['运行', '#a1b2c3d4', 'mono'], ['结果', '成功', 'ok'], ['开始', '17:34:55'], ['用时', '2 分 40 秒']],
    run: [['来源', '控制面'], ['工作流', 'build'], ['运行', '#7f3a9c21', 'mono'], ['结果', '执行中'], ['开始', '17:39:15'], ['已运行', '3:56']],
    fail: [['来源', '控制面'], ['工作流', 'build'], ['运行', '#9c0d1e2f', 'mono'], ['结果', '失败', 'fail'], ['开始', '17:31:02'], ['用时', '1 分 35 秒']],
    old: [['来源', '控制面'], ['工作流', 'pack'], ['运行', '#0f1e2d3c', 'mono'], ['结果', '成功', 'ok'], ['开始', '2 天前 17:20'], ['用时', '1 分 02 秒']],
  };
  const RUNS = [
    { id: '#a1b2c3d4', wf: 'build', start: '17:34:55', dur: '2 分 40 秒', result: 'ok' },
    { id: '#9c0d1e2f', wf: 'build', start: '17:31:02', dur: '1 分 35 秒', result: 'fail' },
    { id: '#8ab1c2d3', wf: 'lint', start: '16:58:20', dur: '41 秒', result: 'ok' },
    { id: '#c3b2a190', wf: 'lint', start: '昨天 17:20', dur: '38 秒', result: 'ok' },
    { id: '#0f1e2d3c', wf: 'pack', start: '2 天前 17:20', dur: '1 分 02 秒', result: 'ok' },
  ];
  const RESULT = { running: '执行中', ok: '成功', fail: '失败' };
  // 示例里还留着输出的两次运行；其余的写「输出没有留下来」
  const RUN_OUTPUT = { '#a1b2c3d4': 'out-run', '#9c0d1e2f': 'out-fail' };
  // 事件：时间、中文名、英文原名（放在提示里）、一句话说明
  const EVENTS = [
    ['17:39:15', '任务开始', 'task_started', '任务 build 开始，编号 #7f3a9c21'],
    ['17:39:16', '步骤开始', 'step_started', '步骤「检出」开始'],
    ['17:39:16', '步骤结束', 'step_finished', '步骤「检出」成功，用时 1 秒'],
    ['17:39:16', '步骤开始', 'step_started', '步骤「安装依赖」开始'],
    ['17:39:21', '步骤结束', 'step_finished', '步骤「安装依赖」成功，用时 4 秒'],
    ['17:39:21', '步骤开始', 'step_started', '步骤「编译」开始'],
    ['17:42:03', '步骤结束', 'step_finished', '步骤「编译」成功，用时 2 分 42 秒'],
    ['17:42:03', '步骤开始', 'step_started', '步骤「测试」开始'],
  ];

  /* ===== 工作台的各个部分 ===== */
  function setChip(text, tone) {
    byId('rw-chip-text').textContent = text;
    const chip = byId('rw-chip');
    if (tone === 'danger' || tone === 'warn') chip.dataset.tone = tone;
    else chip.removeAttribute('data-tone');
    byId('rw-chip-dot').dataset.tone = tone === 'none' ? 'none' : tone;
  }
  function setSub(html, stale) {
    byId('rw-sub-text').innerHTML = html;
    byId('rw-stale').hidden = !stale;
  }
  function setStatus(text, tone) {
    byId('status-runner-text').textContent = text;
    byId('status-dot').dataset.tone = tone === 'none' ? 'none' : tone;
    byId('tab-dot').dataset.tone = tone === 'none' ? 'none' : tone;
  }
  function setActions(stop, restart) {
    byId('rw-stop').disabled = !stop;
    byId('rw-restart').disabled = !restart;
  }
  function setInfo(i) {
    byId('info-version').textContent = i.version;
    byId('info-event').textContent = i.event;
    byId('info-restarts').textContent = i.restarts;
    byId('info-exit').textContent = i.exit;
    byId('info-exit').dataset.tone = i.exitTone || '';
    byId('info-selfcheck').textContent = i.selfcheck;
    byId('info-selfcheck').dataset.tone = i.selfTone || '';
  }
  const INFO_OK = { version: '0.0.4', event: '任务结束 17:36:56', restarts: '0 次', exit: '—', selfcheck: '通过' };

  // 状态条：同一时间只有一条；没有第二条时只留第一句
  function setBanner(b) {
    const el = byId('rw-banner');
    if (!b) { el.hidden = true; return; }
    el.hidden = false;
    el.dataset.tone = b.tone;
    byId('rw-banner-icon').setAttribute('href', b.tone === 'danger' ? '#i-x-circle' : b.tone === 'warning' ? '#i-alert' : '#i-info');
    byId('rw-banner-1').textContent = b.l1;
    byId('rw-banner-2').textContent = b.l2 || '';
    byId('rw-banner-2').hidden = !b.l2;
    byId('rw-banner-more').hidden = !b.raw;
    byId('rw-banner-raw').textContent = b.raw || '';
    const acts = byId('rw-banner-acts');
    acts.replaceChildren();
    (b.acts || []).forEach(([label, act]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn--secondary';
      button.textContent = label;
      button.dataset.act = act;
      acts.append(button);
    });
  }

  function lastLine(last) {
    const line = document.createElement('div');
    line.className = 'rw-last';
    if (!last) { line.textContent = '还没有运行过任务'; return line; }
    line.innerHTML = `${last.label || '上一次运行'} <span class="dlg-mono">${esc(last.wf)} ${esc(last.id)}</span><span data-result="${last.result}">${RESULT[last.result]}</span>${esc(last.when || '')}`;
    return line;
  }
  // 作业区：在执行的任务各占一个按钮；没有在执行的任务时显示上一次运行
  let runningJobs = [];
  function setJobs(j) {
    runningJobs = j.running;
    renderRecent();
    const el = byId('rw-jobs');
    el.replaceChildren();
    if (!j.running.length) { el.append(lastLine(j.last)); return; }
    j.running.forEach((job, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rw-job';
      button.setAttribute('aria-pressed', String(index === (j.selected || 0)));
      button.innerHTML = `${esc(job.wf)} <span class="dlg-mono">${esc(job.id)}</span><small>步骤 ${esc(job.step)}</small>`;
      el.append(button);
    });
    const spacer = document.createElement('span');
    spacer.className = 'spacer';
    const time = document.createElement('span');
    time.className = 'rw-jobs-time';
    time.innerHTML = `已运行 <b>${esc(j.elapsed)}</b>`;
    el.append(spacer, time);
  }

  function setSide(s) {
    byId('side-title').textContent = s.title;
    const body = byId('side-body');
    body.replaceChildren();
    if (s.rows) {
      const section = document.createElement('div');
      section.className = 'rw-sec';
      section.innerHTML = `<h4>运行</h4><dl class="rw-dl">${s.rows.map(([name, value, kind]) => `<dt>${esc(name)}</dt><dd${kind === 'mono' ? ' class="dlg-mono"' : ''}${kind === 'ok' || kind === 'fail' ? ` data-result="${kind}"` : ''}>${esc(value)}</dd>`).join('')}</dl>`;
      body.append(section);
    }
    if (s.steps) {
      const section = document.createElement('div');
      section.className = 'rw-sec';
      section.innerHTML = `<h4>步骤</h4><ol class="rw-steps">${s.steps.map(([name, state, duration]) => `<li data-state="${state}">${state === 'running' ? '<span class="spin" aria-hidden="true"></span>' : `<svg class="icon" aria-hidden="true"><use href="#${state === 'done' ? 'i-check-circle' : state === 'failed' ? 'i-x-circle' : 'i-dot'}"/></svg>`}<span class="name">${esc(name)}</span><span class="dur">${esc(duration)}</span></li>`).join('')}</ol>`;
      body.append(section);
    }
    if (s.note) {
      const p = document.createElement('p');
      p.className = 'rw-side-note';
      p.textContent = s.note;
      body.append(noteSection(p));
    }
  }
  function noteSection(p) {
    const wrap = document.createElement('div');
    wrap.className = 'rw-sec';
    wrap.append(p);
    return wrap;
  }

  const OUTS = ['out-run', 'out-fail', 'out-waiting', 'out-missing', 'out-stopped', 'out-error'];
  function showOut(name) {
    OUTS.forEach((id) => { byId(id).hidden = id !== name; });
    byId('out-new').hidden = true;
  }
  function setWaiting(title, text) {
    byId('out-waiting-title').textContent = title;
    byId('out-waiting-note').textContent = text;
    showOut('out-waiting');
  }

  const TABS = ['output', 'events', 'log', 'settings'];
  let currentTab = 'output';
  function setTab(name, focus) {
    TABS.forEach((t) => {
      const on = t === name;
      const tab = byId(`tab-${t}`);
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      byId(`panel-${t}`).hidden = !on;
    });
    byId('tools-output').hidden = name !== 'output';
    byId('tools-log').hidden = name !== 'log';
    // 设置视图内容较长，不显示「最近运行」
    byId('rw-recent').hidden = name === 'settings';
    currentTab = name;
    if (focus) byId(`tab-${name}`).focus();
  }
  $$('.rw-tab').forEach((tab) => tab.addEventListener('click', () => setTab(tab.dataset.tab)));
  // 方向键在页签之间移动，移到哪个就选中哪个
  $('.rw-tabs').addEventListener('keydown', (event) => {
    const key = event.key;
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
    const index = TABS.indexOf(currentTab);
    const next = key === 'Home' ? 0 : key === 'End' ? TABS.length - 1 : (index + (key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
    event.preventDefault();
    setTab(TABS[next], true);
  });

  // 事件视图
  byId('ev-count').textContent = String(EVENTS.length);
  byId('events').innerHTML = EVENTS.map(([time, name, en, desc]) => `<div><time>${time}</time><span class="ev-name"><button type="button" data-tip="${en}" aria-label="${name}（${en}）">${name}</button></span><span class="ev-desc">${esc(desc)}</span></div>`).join('');

  // 最近运行
  // 最近运行：在执行的任务排在最前，其后是已经结束的
  function recentRuns() {
    return runningJobs.map((job) => ({ id: job.id, wf: job.wf, start: job.start, dur: '—', result: 'running' })).concat(RUNS);
  }
  function renderRecent(selectedId) {
    const runs = recentRuns();
    $('.dlg-mono', byId('recent-toggle')).textContent = String(runs.length);
    const last = runs.find((run) => run.result !== 'running');
    byId('recent-last').textContent = last ? `最近一次：${last.wf} · ${RESULT[last.result]}` : '';
    byId('recent-last').dataset.result = last ? last.result : 'ok';
    byId('recent-rows').innerHTML = runs.map((run) => `<tr${run.id === selectedId ? ' aria-selected="true"' : ''} data-run="${run.id}"><td><span data-result="${run.result}">${run.result === 'running' ? '<span class="spin" aria-hidden="true"></span>' : ''}${RESULT[run.result]}</span></td><td class="dlg-mono">${run.id}</td><td>${esc(run.wf)}</td><td>${esc(run.start)}</td><td>${esc(run.dur)}</td></tr>`).join('');
    byId('recent-body').hidden = byId('recent-toggle').getAttribute('aria-expanded') !== 'true';
  }
  byId('recent-toggle').addEventListener('click', () => {
    const open = byId('recent-toggle').getAttribute('aria-expanded') !== 'true';
    byId('recent-toggle').setAttribute('aria-expanded', String(open));
    byId('recent-body').hidden = !open;
  });
  byId('recent-rows').addEventListener('click', (event) => {
    const row = event.target.closest('tr[data-run]');
    if (!row) return;
    const run = recentRuns().find((item) => item.id === row.dataset.run);
    if (!run || run.result === 'running') return;
    // 选中一条已经结束的运行：作业区、输出区、右侧栏都换成它的
    setJobs({ running: runningJobs, last: { wf: run.wf, id: run.id, result: run.result, when: '', label: '选中的运行' } });
    renderRecent(row.dataset.run);
    setSide({ title: '选中的运行', rows: [['来源', '控制面'], ['工作流', run.wf], ['运行', run.id, 'mono'], ['结果', RESULT[run.result], run.result], ['开始', run.start], ['用时', run.dur]] });
    showOut(RUN_OUTPUT[run.id] || 'out-missing');
    setTab('output');
  });

  /* ===== 操作回执：出现在触发它的按钮旁边，3 秒后消失 ===== */
  let receiptTimer = 0;
  function receiptNear(button, text) {
    $$('.rw-receipt.is-temp', button.parentElement).forEach((el) => el.remove());
    const el = document.createElement('span');
    el.className = 'rw-receipt is-temp';
    el.setAttribute('role', 'status');
    el.innerHTML = `<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>${esc(text)}`;
    button.after(el);
    clearTimeout(receiptTimer);
    receiptTimer = setTimeout(() => el.remove(), 3000);
  }
  const headerReceipt = byId('rw-receipt');
  function showReceipt(text) {
    byId('rw-receipt-text').textContent = text;
    headerReceipt.hidden = false;
    clearTimeout(receiptTimer);
    receiptTimer = setTimeout(() => { headerReceipt.hidden = true; }, 3000);
  }
  function busy(button, label) {
    const text = $('[data-role="label"]', button);
    text.textContent = label;
    button.disabled = true;
    setTimeout(() => { text.textContent = button.dataset.label; button.disabled = false; }, 700);
  }
  byId('rw-stop').dataset.label = '停止';
  byId('rw-restart').dataset.label = '重启';
  byId('rw-stop').addEventListener('click', () => {
    busy(byId('rw-stop'), '停止中…');
    setTimeout(() => { render('stopped'); showReceipt('已停止'); }, 700);
  });
  byId('rw-restart').addEventListener('click', () => {
    busy(byId('rw-restart'), '重启中…');
    setTimeout(() => { showReceipt('已重启'); }, 700);
  });
  byId('status-runner').addEventListener('click', () => note('Runner 页签已经打开'));

  // 状态条上的按钮
  byId('rw-banner-acts').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-act]');
    if (!button) return;
    const act = button.dataset.act;
    if (act === 'restart-now') { showReceipt('已重启'); render('running'); }
    else if (act === 'retry') { note('已重新读取'); render('idle'); }
    else if (act === 'output') setTab('output');
    else note(act === 'task-page' ? '打开任务页面' : '已重试');
  });

  // 右侧栏的显示与隐藏
  function setSidePanel(on) {
    byId('rw-main').dataset.side = on ? 'on' : 'off';
    byId('side-toggle').setAttribute('aria-pressed', String(on));
    byId('side-toggle-2').setAttribute('aria-pressed', String(on));
  }
  [byId('side-toggle'), byId('side-toggle-2')].forEach((button) => button.addEventListener('click', () => setSidePanel(byId('rw-main').dataset.side !== 'on')));

  // 作业区：点哪个任务，输出和右侧栏就显示哪一个
  byId('rw-jobs').addEventListener('click', (event) => {
    const button = event.target.closest('.rw-job');
    if (!button) return;
    $$('.rw-job').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    const isLint = button.textContent.includes('lint');
    setSide({ title: '当前任务', rows: isLint ? [['来源', '控制面'], ['工作流', 'lint'], ['运行', '#5d2e8f10', 'mono'], ['结果', '执行中'], ['开始', '17:40:02'], ['已运行', '1:49']] : ROWS.run, steps: isLint ? [['检出', 'done', '1 秒'], ['检查', 'running', '1:48'], ['报告', 'pending', '']] : STEPS.running });
  });

  // 查找：只隐藏不符合的行，计数写在旁边
  function filterLines(input, linesSelector, countEl, extra) {
    const needle = input.value.trim().toLowerCase();
    const lines = $$(linesSelector).filter((el) => !el.closest('[hidden]'));
    let hits = 0;
    lines.forEach((line) => {
      const match = (!needle || line.textContent.toLowerCase().includes(needle)) && (!extra || extra(line));
      line.hidden = !match;
      if (match) hits += 1;
    });
    countEl.hidden = !needle && !extra;
    countEl.textContent = hits ? `${hits} 行` : '没有找到';
  }
  byId('out-search').addEventListener('input', () => filterLines(byId('out-search'), '.rw-out > span', byId('out-search-count')));
  let logLevel = 'all';
  function filterLog() {
    const level = logLevel;
    filterLines(byId('log-search'), '#log-lines > div', byId('log-search-count'), level === 'all' ? null : (line) => line.classList.contains(level === 'err' ? 'is-err' : 'is-warn'));
  }
  byId('log-search').addEventListener('input', filterLog);
  $$('#tools-log [data-level]').forEach((button) => button.addEventListener('click', () => {
    logLevel = button.dataset.level;
    $$('#tools-log [data-level]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
    filterLog();
  }));
  byId('out-follow').addEventListener('click', (event) => {
    const on = event.currentTarget.getAttribute('aria-pressed') !== 'true';
    event.currentTarget.setAttribute('aria-pressed', String(on));
  });
  // 复制：按钮旁边出现回执；按钮不会因此失去焦点
  $$('[data-copy]').forEach((button) => button.addEventListener('click', () => receiptNear(button, '已复制')));
  ['out-clear', 'log-clear'].forEach((id) => byId(id).addEventListener('click', () => note('已清除显示；记录文件不变')));
  byId('out-save').addEventListener('click', () => note('另存为文件'));
  byId('out-start').addEventListener('click', () => { render('idle'); showReceipt('已启动'); });
  byId('out-new').addEventListener('click', (event) => { if (event.target.closest('button')) byId('out-new').hidden = true; });
  $$('[data-note]').forEach((button) => button.addEventListener('click', () => note(button.dataset.note)));

  /* ===== 设置：有未保存的更改时保存栏变化；出错时是一句中文加「详情」 ===== */
  let silent = false;
  let saveState = 'clean';
  function setSave(state) {
    saveState = state;
    const text = byId('save-text');
    const mark = byId('set-mark');
    byId('save-more').hidden = state !== 'error';
    byId('save-retry').hidden = state !== 'error';
    text.dataset.tone = state === 'ok' ? 'ok' : state === 'error' ? 'danger' : '';
    text.innerHTML = state === 'clean' ? '没有未保存的更改'
      : state === 'dirty' ? '有未保存的更改 · 保存后重启 Runner'
      : state === 'saved' ? '<svg class="icon" aria-hidden="true"><use href="#i-check"/></svg>已保存，Runner 已重启'
      : '没有保存，Runner 仍在使用原来的设置';
    mark.hidden = state !== 'dirty' && state !== 'error';
    byId('set-mark-text').textContent = state === 'error' ? '，有没有保存的更改' : '，有未保存的更改';
    byId('save-discard').disabled = state === 'clean' || state === 'saved';
    byId('save-button').disabled = state !== 'dirty';
    byId('save-spin').hidden = true;
  }
  function applySource() {
    const github = $('[name="source"]:checked', form).value === 'github';
    byId('rs-control').hidden = github;
    byId('rs-ticket').hidden = github;
    byId('rs-github').hidden = !github;
  }
  function applyPlain() {
    byId('set-plain-note').hidden = !byId('set-plain').checked;
  }
  function resetSettings() {
    silent = true;
    form.reset();
    $$('.rs-chip[data-track]', form).forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.default === 'on')));
    setGhRegistered(false);
    silent = false;
    applySource();
    applyPlain();
    setSave('clean');
    byId('set-url-error').hidden = true;
    byId('set-url').setAttribute('aria-invalid', 'false');
  }
  form.addEventListener('input', () => { if (!silent) setSave('dirty'); });
  form.addEventListener('change', () => {
    applySource();
    applyPlain();
    if (!silent) setSave('dirty');
  });
  $$('.rs-chip', form).forEach((chip) => chip.addEventListener('click', () => {
    if (chip.classList.contains('rs-chip--add')) { note('在这里输入自定义的能力'); return; }
    chip.setAttribute('aria-pressed', String(chip.getAttribute('aria-pressed') !== 'true'));
    if (!silent) setSave('dirty');
  }));
  // 控制面地址：离开输入框或提交时才显示出错，改正后立即撤掉
  function checkUrl() {
    const input = byId('set-url');
    const bad = input.value.trim() === '';
    input.setAttribute('aria-invalid', String(bad));
    byId('set-url-error').hidden = !bad;
    return !bad;
  }
  byId('set-url').addEventListener('blur', () => { if (byId('set-url').value !== byId('set-url').defaultValue) checkUrl(); });
  byId('set-url').addEventListener('input', () => { byId('set-url-error').hidden = true; byId('set-url').setAttribute('aria-invalid', 'false'); });
  byId('save-discard').addEventListener('click', () => open(byId('dlg-discard')));
  byId('save-retry').addEventListener('click', () => save());
  function save() {
    if (!checkUrl()) { byId('set-url').focus(); return; }
    byId('save-spin').hidden = false;
    byId('save-button').disabled = true;
    setTimeout(() => {
      byId('save-spin').hidden = true;
      setSave('saved');
    }, 600);
  }
  form.addEventListener('submit', (event) => { event.preventDefault(); save(); });

  function setGhRegistered(on) {
    byId('gh-status').dataset.tone = on ? '' : 'warn';
    byId('gh-status').innerHTML = on
      ? '<svg class="icon" aria-hidden="true"><use href="#i-check-circle"/></svg><span>已登记，名称 polaris-1897</span>'
      : '<svg class="icon" aria-hidden="true"><use href="#i-alert"/></svg><span>尚未登记，登记后启动</span>';
    byId('gh-register').hidden = on;
    byId('gh-remove').hidden = !on;
  }

  /* ===== 对话框 ===== */
  function isDirty(dlg) {
    return $$('[data-track]', dlg).some((input) => input.value !== input.defaultValue || input.checked !== input.defaultChecked);
  }
  function open(dlg) {
    if (!dlg.open) dlg.showModal();
  }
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
  }
  function showKeepHint(dlg) {
    const hint = $('[data-role="hint"]', dlg);
    if (!hint) return;
    hint.textContent = hint.dataset.keep;
    hint.classList.add('is-on');
  }
  $$('[data-close]').forEach((button) => button.addEventListener('click', () => button.closest('dialog').close('cancel')));
  $$('dialog.dlg').forEach((dlg) => {
    dlg.addEventListener('cancel', (event) => { event.preventDefault(); dlg.close('cancel'); });
    dlg.addEventListener('click', (event) => onBackdropClick(dlg, event));
    // 输入法正在输入时按回车不提交
    dlg.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.isComposing) event.preventDefault();
    });
    dlg.addEventListener('close', () => {
      const hint = $('[data-role="hint"]', dlg);
      if (hint) { hint.classList.remove('is-on'); hint.textContent = ''; }
    });
    $$('[data-track]', dlg).forEach((input) => input.addEventListener('input', () => {
      const hint = $('[data-role="hint"]', dlg);
      if (hint) { hint.classList.remove('is-on'); hint.textContent = ''; }
    }));
    // 显示与隐藏输入的内容
    $$('[data-toggle-eye]', dlg).forEach((button) => button.addEventListener('click', () => {
      const input = $('input', button.parentElement);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.setAttribute('aria-pressed', String(show));
      button.setAttribute('aria-label', show ? '隐藏内容' : '显示内容');
      $('[data-icon="show"]', button).hidden = show;
      $('[data-icon="hide"]', button).hidden = !show;
    }));
  });
  // 带输入框的两个对话框：内容为空时在输入框下面说明；提交后按钮显示进行中
  // 出错的画面（input 的 data-fail）里，提交后显示出错的那一块，对话框不关闭
  function submitWithInput(dlg, inputId, errorId, statusId, emptyText, onDone) {
    const input = byId(inputId);
    const error = byId(errorId);
    if (input.value.trim() === '') {
      error.hidden = false;
      $('span', error).textContent = emptyText;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    error.hidden = true;
    input.setAttribute('aria-invalid', 'false');
    $('[data-role="spin"]', dlg).hidden = false;
    $('[data-role="primary"]', dlg).disabled = true;
    setTimeout(() => {
      $('[data-role="spin"]', dlg).hidden = true;
      $('[data-role="primary"]', dlg).disabled = false;
      if (input.dataset.fail === 'true') { byId(statusId).hidden = false; return; }
      dlg.close('ok');
      onDone?.();
    }, 600);
  }
  byId('dlg-ticket').addEventListener('submit', (event) => {
    event.preventDefault();
    submitWithInput(byId('dlg-ticket'), 'dlg-ticket-input', 'dlg-ticket-error', 'dlg-ticket-status', '请粘贴注册票据', () => showReceipt('已录入注册票据'));
  });
  byId('dlg-github').addEventListener('submit', (event) => {
    event.preventDefault();
    submitWithInput(byId('dlg-github'), 'dlg-github-input', 'dlg-github-error', 'dlg-github-status', '请粘贴 GitHub 登记令牌', () => {
      setGhRegistered(true);
      showReceipt('已登记 GitHub Runner');
    });
  });
  byId('dlg-ticket').addEventListener('input', () => { byId('dlg-ticket-error').hidden = true; });
  byId('dlg-github').addEventListener('input', () => { byId('dlg-github-error').hidden = true; });
  byId('dlg-change').addEventListener('close', () => {
    if (byId('dlg-change').returnValue === 'change') {
      setSub('polaris-1897 · 控制面 · <span class="dlg-mono">ci2.example.com</span>', false);
      showReceipt('控制面已更换');
    }
  });
  byId('dlg-remove').addEventListener('close', () => {
    if (byId('dlg-remove').returnValue === 'remove') { setGhRegistered(false); showReceipt('已移除 GitHub 登记'); }
  });
  byId('dlg-discard').addEventListener('close', () => {
    if (byId('dlg-discard').returnValue === 'discard') { resetSettings(); }
  });

  /* ===== 菜单：位置按触发它的按钮摆放；方向键、Esc、点别处、滚动、切窗口 ===== */
  let invoker = null;
  let scrollMarks = [];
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
      button.className = 'menu-item';
      button.setAttribute('role', 'menuitem');
      button.tabIndex = -1;
      button.textContent = item.text;
      button.dataset.act = item.act;
      return button;
    }));
  }
  function place(el, anchor) {
    // 量的是排版尺寸：菜单展开时有一个很小的缩放过渡，用 boundingClientRect 会量到缩放中的大小
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const win = byId('app').getBoundingClientRect();
    const left = anchor.right - w;
    el.style.left = `${Math.max(win.left + M, Math.min(left, win.right - w - M))}px`;
    let top = anchor.bottom + 4;
    if (top + h > win.bottom - M && anchor.top - 4 - h >= win.top + M) top = anchor.top - 4 - h;
    el.style.top = `${Math.max(win.top + M, Math.min(top, win.bottom - h - M))}px`;
  }
  function closeMenus(reason) {
    const target = invoker;
    menus().forEach((el) => { if (el.matches(':popover-open')) el.hidePopover(); });
    byId('rw-more').setAttribute('aria-expanded', 'false');
    invoker = null;
    if ((reason === 'keyboard' || reason === 'item') && target) target.focus();
  }
  const menus = () => [menu];
  function openMenu(anchor, from) {
    closeMenus('switch');
    fillMenu(menu, [
      { act: 'copy-diag', text: '复制诊断' },
      { act: 'refresh', text: '刷新状态' },
      { act: 'open-log', text: '打开日志目录' },
      '—',
      { act: 'task-page', text: '查看任务页面' },
    ]);
    menu.showPopover();
    place(menu, anchor);
    invoker = from;
    from.setAttribute('aria-expanded', 'true');
    scrollMarks = [byId('rw'), document.scrollingElement].map((el) => [el, el.scrollTop, el.scrollLeft]);
    $('.menu-item', menu)?.focus();
  }
  byId('rw-more').addEventListener('click', () => {
    if (byId('rw-more').getAttribute('aria-expanded') === 'true') { closeMenus('keyboard'); return; }
    openMenu(byId('rw-more').getBoundingClientRect(), byId('rw-more'));
  });
  menu.addEventListener('keydown', (event) => {
    const items = $$('.menu-item', menu);
    const index = items.indexOf(document.activeElement);
    const key = event.key;
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      items[Math.max(0, Math.min(items.length - 1, index + (key === 'ArrowDown' ? 1 : -1)))]?.focus();
    } else if (key === 'Home' || key === 'End') {
      event.preventDefault();
      (key === 'Home' ? items[0] : items[items.length - 1])?.focus();
    } else if (key === 'Escape') {
      event.preventDefault();
      closeMenus('keyboard');
    } else if (key === 'Tab') {
      closeMenus('keyboard');
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (!menu.matches(':popover-open')) return;
    if (menu.contains(event.target)) return;
    if (event.target.closest('#rw-more')) return;
    closeMenus('pointer');
  }, true);
  document.addEventListener('scroll', (event) => {
    if (!menu.matches(':popover-open')) return;
    // 视口滚动时，事件的目标是 document
    const el = event.target === document ? document.scrollingElement : event.target;
    const mark = scrollMarks.find(([m]) => m === el);
    if (!mark || el.scrollTop !== mark[1] || el.scrollLeft !== mark[2]) closeMenus('pointer');
  }, true);
  window.addEventListener('blur', () => closeMenus('pointer'));
  menu.addEventListener('click', (event) => {
    const item = event.target.closest('.menu-item');
    if (!item) return;
    const act = item.dataset.act;
    if (act === 'copy-diag') { showReceipt('已复制诊断'); }
    else if (act === 'refresh') note('已刷新状态');
    else if (act === 'open-log') note('打开日志目录');
    else note('打开任务页面');
    closeMenus('item');
  });

  /* ===== 提示：图标按钮的名称、事件的英文原名 ===== */
  let tipFor = null;
  function showTip(target, text) {
    tip.textContent = text;
    tip.hidden = false;
    const r = target.getBoundingClientRect();
    tip.style.left = `${Math.max(M, Math.min(r.left + r.width / 2 - tip.offsetWidth / 2, innerWidth - tip.offsetWidth - M))}px`;
    tip.style.top = `${r.bottom + 4}px`;
    tipFor = target;
    target.setAttribute('aria-describedby', 'tip');
  }
  function hideTip() {
    if (tipFor) tipFor.removeAttribute('aria-describedby');
    tipFor = null;
    tip.hidden = true;
  }
  function tipTarget(event) {
    const el = event.target.closest('[data-tip]');
    return el && !el.disabled ? el : null;
  }
  document.addEventListener('mouseover', (event) => {
    const el = tipTarget(event);
    if (!el || el === tipFor) return;
    hideTip();
    showTip(el, el.dataset.tip);
  });
  document.addEventListener('mouseout', (event) => {
    const el = event.target.closest('[data-tip]');
    if (el && !(event.relatedTarget && event.relatedTarget.closest('[data-tip]') === el)) hideTip();
  });
  document.addEventListener('focusin', (event) => {
    const el = tipTarget(event);
    hideTip();
    if (el) showTip(el, el.dataset.tip);
  });
  document.addEventListener('focusout', hideTip);

  /* ===== 等待重启：倒计时由脚本更新 ===== */
  let countdownTimer = 0;
  function stopCountdown() {
    clearInterval(countdownTimer);
    countdownTimer = 0;
  }
  function startCountdown() {
    stopCountdown();
    let left = 8;
    const line = byId('rw-banner-2');
    const tick = () => {
      line.textContent = `${left} 秒后进行第 3 次重试`;
      left -= 1;
      if (left < 0) { line.textContent = '正在重新启动…'; left = 8; }
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
  }

  /* ===== 画面：工作台的几种状态、四个视图、对话框 ===== */
  const COMMON = { side: { title: '上一次任务', rows: ROWS.last, steps: STEPS.done } };
  function base() {
    stopCountdown();
    setBanner(null);
    headerReceipt.hidden = true;
    setSub(SUB_CONTROL, false);
    setActions(true, true);
    setTab('output');
    setSidePanel(true);
    showOut('out-waiting');
    byId('log-error').hidden = true;
    byId('log-lines').hidden = false;
    byId('log-foot').hidden = false;
    byId('out-search').value = '';
    byId('log-search').value = '';
    byId('rw-recent').hidden = false;
    byId('recent-toggle').setAttribute('aria-expanded', 'false');
    renderRecent();
    resetSettings();
  }
  const VIEWS = {
    idle: () => {
      setChip('等待任务', 'ok');
      setJobs({ running: [], last: LAST_OK });
      setWaiting('Runner 已就绪，正在等待任务', '收到任务后在这里显示输出');
      setSide(COMMON.side);
      setInfo(INFO_OK);
      setStatus('Runner 等待任务', 'ok');
    },
    running: () => {
      setChip('执行任务中', 'busy');
      setJobs({ running: [JOB_RUN], elapsed: '3:56' });
      showOut('out-run');
      setSide({ title: '当前任务', rows: ROWS.run, steps: STEPS.running });
      setInfo({ ...INFO_OK, event: '步骤开始 17:42:03' });
      setStatus('Runner 执行任务中 3:56', 'busy');
    },
    multi: () => {
      setChip('执行 2 个任务', 'busy');
      setJobs({ running: [JOB_RUN, JOB_LINT], elapsed: '3:56' });
      showOut('out-run');
      setSide({ title: '当前任务', rows: ROWS.run, steps: STEPS.running, note: '另一个任务 lint 也在执行，在上方切换' });
      setInfo({ ...INFO_OK, event: '步骤开始 17:42:03' });
      setStatus('Runner 执行 2 个任务', 'busy');
    },
    failed: () => {
      setChip('等待任务', 'ok');
      setBanner({
        tone: 'danger',
        l1: '上一次任务 build 没有成功',
        l2: '步骤「测试」以退出码 1 结束 · 17:32 结束',
        raw: 'Process completed with exit code 1',
        acts: [['查看输出', 'output'], ['查看任务页面', 'task-page']],
      });
      setJobs({ running: [], last: LAST_FAIL });
      showOut('out-fail');
      setSide({ title: '上一次任务', rows: ROWS.fail, steps: STEPS.failed });
      setInfo({ ...INFO_OK, event: '任务结束 17:32:36' });
      setStatus('Runner 等待任务', 'ok');
    },
    restart: () => {
      setChip('等待重启', 'warn');
      setBanner({
        tone: 'warning',
        l1: 'Runner 上一次启动后退出（退出码 1）',
        l2: '8 秒后进行第 3 次重试',
        acts: [['现在重启', 'restart-now']],
      });
      setJobs({ running: [], last: LAST_OK });
      setWaiting('Runner 正在重新启动', '启动完成后在这里显示输出');
      setSide(COMMON.side);
      setInfo({ version: '0.0.4', event: '已退出 17:40:12', restarts: '2 次', exit: '1', exitTone: 'danger', selfcheck: '通过' });
      setStatus('Runner 等待重启', 'warn');
      startCountdown();
    },
    unreachable: () => {
      setChip('无法连接控制面', 'danger');
      setBanner({
        tone: 'danger',
        l1: '无法连接控制面 ci.example.com',
        l2: '每 30 秒重试一次，连接恢复后自动继续',
        raw: 'Get "https://ci.example.com/api/v1/worker/poll": dial tcp: i/o timeout',
        acts: [['立即重试', 'retry-now']],
      });
      setJobs({ running: [], last: LAST_OK });
      setWaiting('无法连接控制面，暂时收不到任务', '连接恢复后自动继续，不需要重新启动');
      setSide(COMMON.side);
      setInfo({ ...INFO_OK, event: '连接失败 17:40:02' });
      setSub(SUB_CONTROL, false);
      setStatus('Runner 无法连接控制面', 'danger');
    },
    'state-error': () => {
      setChip('状态未知', 'danger');
      setBanner({
        tone: 'danger',
        l1: '没有读到 Runner 的状态',
        l2: '显示的是 17:34 读到的信息，「停止」和「重启」暂不可用',
        raw: 'read status: connection reset by peer',
        acts: [['重试', 'retry']],
      });
      setActions(false, false);
      setSub(SUB_CONTROL, true);
      setJobs({ running: [], last: { wf: 'build', id: '#7f3a9c21', result: 'running', when: '' } });
      showOut('out-run');
      setSide({ title: '当前任务（17:34 读到）', rows: ROWS.run, steps: STEPS.running });
      setInfo({ version: '—', event: '—', restarts: '—', exit: '—', selfcheck: '—' });
      setStatus('Runner 状态未知', 'danger');
    },
    stopped: () => {
      setChip('已停止', 'none');
      setActions(false, false);
      setJobs({ running: [], last: LAST_OK });
      showOut('out-stopped');
      setSide(COMMON.side);
      setInfo({ ...INFO_OK, event: '已停止 17:20:11' });
      setStatus('Runner 已停止', 'none');
    },
    'no-output': () => {
      VIEWS.idle();
      setJobs({ running: [], last: { wf: 'pack', id: '#0f1e2d3c', result: 'ok', when: ' · 2 天前', label: '选中的运行' } });
      showOut('out-missing');
      setSide({ title: '选中的运行', rows: ROWS.old });
      byId('recent-toggle').setAttribute('aria-expanded', 'true');
      renderRecent('#0f1e2d3c');
    },
    'output-error': () => {
      VIEWS.running();
      showOut('out-error');
    },
    events: () => { VIEWS.idle(); setTab('events'); },
    log: () => { VIEWS.idle(); setTab('log'); },
    'log-error': () => {
      VIEWS.running();
      setTab('log');
      byId('log-lines').hidden = true;
      byId('log-foot').hidden = true;
      byId('log-error').hidden = false;
    },
    settings: () => { VIEWS.idle(); setTab('settings'); },
    'settings-dirty': () => {
      VIEWS.settings();
      silent = true;
      byId('set-plain').checked = true;
      byId('set-concurrency').value = '2';
      silent = false;
      applyPlain();
      setSave('dirty');
    },
    'settings-error': () => {
      VIEWS['settings-dirty']();
      setSave('error');
      byId('save-raw').textContent = 'write ticket: key asset store: write failed';
    },
    'settings-github': () => {
      VIEWS.settings();
      silent = true;
      $('[name="source"][value="github"]', form).checked = true;
      silent = false;
      applySource();
      setSave('clean');
      // 截图时让「GitHub 仓库」一节落在视野中间，不被保存栏挡住
      byId('rs-github').scrollIntoView({ block: 'center' });
    },
    receipt: () => { VIEWS.idle(); showReceipt('已重启'); },
    'menu-more': () => {
      VIEWS.idle();
      requestAnimationFrame(() => openMenu(byId('rw-more').getBoundingClientRect(), byId('rw-more')));
    },
  };
  const OPEN = {
    ticket: () => { base(); byId('dlg-ticket-status').hidden = true; byId('dlg-ticket-input').dataset.fail = 'false';
      byId('dlg-ticket-input').value = ''; open(byId('dlg-ticket')); },
    'ticket-error': () => {
      base();
      byId('dlg-ticket-status').hidden = false;
      byId('dlg-ticket-error').hidden = true;
      byId('dlg-ticket-input').value = 'ticket-example-value';
      byId('dlg-ticket-input').dataset.fail = 'true';
      open(byId('dlg-ticket'));
    },
    github: () => { base(); byId('dlg-github-status').hidden = true; byId('dlg-github-error').hidden = true; byId('dlg-github-input').dataset.fail = 'false';
      byId('dlg-github-input').value = ''; open(byId('dlg-github')); },
    'github-error': () => {
      base();
      byId('dlg-github-status').hidden = false;
      byId('dlg-github-error').hidden = true;
      byId('dlg-github-input').value = 'ghp-example';
      byId('dlg-github-input').dataset.fail = 'true';
      open(byId('dlg-github'));
    },
    change: () => { base(); open(byId('dlg-change')); },
    remove: () => { base(); setGhRegistered(true); open(byId('dlg-remove')); },
    discard: () => { VIEWS['settings-dirty'](); open(byId('dlg-discard')); },
  };
  const RUN = { ...VIEWS, ...OPEN };
  function render(name) {
    if (OPEN[name]) { OPEN[name](); return; }
    base();
    VIEWS[name]?.();
  }
  $$('[data-view]').forEach((button) => button.addEventListener('click', () => render(button.dataset.view)));
  $$('[data-tab-demo]').forEach((button) => button.addEventListener('click', () => render(button.dataset.tabDemo)));
  $$('[data-menu-demo]').forEach((button) => button.addEventListener('click', () => render(`menu-${button.dataset.menuDemo}`)));
  $$('[data-open]').forEach((button) => button.addEventListener('click', () => render(button.dataset.open)));
  render('idle');

  /* ===== 导出图片：?export=入口&accent=配色。画面摆好以后通知导出脚本。 ===== */
  const exportId = params.get('export');
  if (exportId) document.documentElement.classList.add('exporting');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (exportId && RUN[exportId]) RUN[exportId]();
    requestAnimationFrame(() => requestAnimationFrame(() => { window.__ready = true; }));
  }));

  // 截图范围：工作台的画面截整个窗口；对话框的画面截打开着的对话框（四周各留 48）
  window.__clip = () => {
    const open = $$('dialog.dlg[open]');
    const appRect = byId('app').getBoundingClientRect();
    if (!open.length) return { x: appRect.left, y: appRect.top, width: appRect.width, height: appRect.height };
    let left = Infinity; let top = Infinity; let right = -Infinity; let bottom = -Infinity;
    open.forEach((dlg) => {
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
