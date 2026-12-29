// 对话框设计稿的行为。属于设计稿页面，不属于应用的组件。
// 规定见 design/spec.md 第七节。
(() => {
  'use strict';

  const params = new URLSearchParams(location.search);
  const stage = document.getElementById('stage');
  const stageApp = document.getElementById('stage-app');
  const log = document.getElementById('log');
  const logText = document.getElementById('log-text');
  const ACCENTS = ['graphite', 'midnight', 'onedark', 'dracula', 'nord', 'solarized', 'light'];
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const byId = (id) => document.getElementById(id);

  const ssh = byId('dlg-ssh');
  const hostkey = byId('dlg-hostkey');
  const del = byId('dlg-delete');
  const notice = byId('dlg-notice');
  const error = byId('dlg-error');
  const rename = byId('dlg-rename');
  const save = byId('dlg-save');
  const perm = byId('dlg-perm');
  const jump = byId('dlg-jump');
  const jumpPw = $('#dlg-jump-pw');
  const jumpError = $('#dlg-jump-error');
  const pw = $('#dlg-ssh-pw');
  const nameInput = $('#dlg-rename-name');
  const nameError = $('#dlg-rename-error');
  let sshTimer = 0;
  let jumpTimer = 0;

  /* ===== 配色 ===== */
  const backdropCache = new Map();
  // 背景：应用的界面截图（深色与浅色各一张）；截图不在时用纯色背景
  function applyBackdrop(done) {
    const key = stage.dataset.accent === 'light' ? 'backdropLight' : 'backdropDark';
    const src = stage.dataset[key];
    const finish = (ok) => {
      stageApp.style.backgroundImage = ok ? `url("${src}")` : 'none';
      if (done) done();
    };
    if (backdropCache.has(src)) { finish(backdropCache.get(src)); return; }
    const img = new Image();
    img.onload = () => { backdropCache.set(src, img.naturalWidth > 0); finish(backdropCache.get(src)); };
    img.onerror = () => { backdropCache.set(src, false); finish(false); };
    img.src = src;
  }

  function setAccent(id) {
    if (!ACCENTS.includes(id)) id = 'graphite';
    stage.dataset.accent = id;
    $$('[data-accent-pick]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.accentPick === id)));
    applyBackdrop();
  }
  $$('[data-accent-pick]').forEach((b) => b.addEventListener('click', () => setAccent(b.dataset.accentPick)));
  setAccent(params.get('accent') || 'graphite');

  /* ===== 打开与关闭 ===== */
  function open(dlg) {
    if (!dlg.open) dlg.showModal();
  }

  function isDirty(dlg) {
    return $$('[data-track]', dlg).some((input) => input.value !== input.defaultValue);
  }

  // 点遮罩（Chromium 132 没有声明式写法，自己判断点击是否落在对话框之外）
  function onBackdropClick(dlg, event) {
    if (event.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (inside) return;
    const mode = dlg.dataset.dismiss;
    if (mode === 'close') { dlg.close('dismiss'); return; }
    if (mode === 'keep') {
      if (isDirty(dlg)) {
        $$('[data-role="hint"]', dlg).forEach((h) => h.classList.add('is-on'));
      } else {
        dlg.close('dismiss');
      }
    }
    // 授权类对话框（none）：不作任何应答
  }

  function note(text) {
    logText.textContent = text;
    log.hidden = false;
  }

  // 表单里只把主按钮写成提交按钮，「取消」、关闭、文字链接都是普通按钮（带 data-close，值是关闭时返回的结果）。
  // 这样在输入框里按回车触发的是主按钮；「取消」写成提交按钮的话，回车触发的是排在最前面的它。
  $$('[data-close]').forEach((button) => button.addEventListener('click', () => {
    button.closest('dialog').close(button.dataset.close || 'cancel');
  }));

  // 中文没有按词断行的写法（word-break: auto-phrase 对中文不起作用）。
  // 标了 data-words 的段落，把列出的词用不换行连接符（U+2060）连起来，折行时不会把词拆在两行。
  $$('[data-words]').forEach((paragraph) => {
    const words = paragraph.dataset.words.split(' ');
    paragraph.textContent = words.reduce(
      (text, word) => text.split(word).join([...word].join('\u2060')),
      paragraph.textContent,
    );
  });

  $$('dialog.dlg').forEach((dlg) => {
    dlg.addEventListener('cancel', (event) => { event.preventDefault(); dlg.close('cancel'); });
    dlg.addEventListener('click', (event) => onBackdropClick(dlg, event));
    // 输入法正在输入时按回车不提交
    dlg.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.isComposing) event.preventDefault();
    });
    dlg.addEventListener('close', () => {
      if (!dlg.returnValue) return;
      let extra = '';
      if (dlg === perm && $('input[name="remember"]', perm).checked) extra = '（本次会话不再询问）';
      note(`「${$('.dlg-title', dlg).textContent}」返回 ${dlg.returnValue}${extra}`);
    });
    // 每次打开时清掉「还开着」的说明
    dlg.addEventListener('close', () => $$('[data-role="hint"]', dlg).forEach((h) => h.classList.remove('is-on')));
    $$('[data-track]', dlg).forEach((input) => input.addEventListener('input', () => {
      $$('[data-role="hint"]', dlg).forEach((h) => h.classList.remove('is-on'));
    }));
  });

  /* ===== 输入 SSH 密码：四种状态 ===== */
  function setSsh(state) {
    const primary = $('[data-role="primary"]', ssh);
    const busy = state === 'connecting' || state === 'waiting';
    ssh.dataset.state = state;
    $('[data-role="danger"]', ssh).hidden = state !== 'failed';
    $('[data-role="info"]', ssh).hidden = state !== 'waiting';
    pw.setAttribute('aria-invalid', String(state === 'failed'));
    primary.disabled = busy;
    primary.classList.toggle('btn--busy', busy);
    $('[data-role="spin"]', primary).hidden = !busy;
    $('[data-role="label"]', primary).textContent = busy ? '正在连接' : '连接';
  }

  ssh.addEventListener('submit', (event) => {
    // 表单里只有「连接」是提交按钮
    event.preventDefault();
    setSsh('connecting');
    sshTimer = setTimeout(() => { setSsh('waiting'); open(hostkey); }, 700);
  });
  ssh.addEventListener('close', () => {
    clearTimeout(sshTimer);
    pw.value = '';
    pw.type = 'password';
    setSsh('idle');
  });
  hostkey.addEventListener('close', () => {
    clearTimeout(sshTimer);
    if (!ssh.open || ssh.dataset.state !== 'waiting') return;
    ssh.close(hostkey.returnValue === 'trust' ? 'connected' : 'cancel');
  });

  // 显示或隐藏密码
  $$('[data-toggle-eye]').forEach((button) => button.addEventListener('click', () => {
    const input = $('.dlg-input', button.parentElement);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(show));
    button.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
    $('[data-icon="show"]', button).hidden = show;
    $('[data-icon="hide"]', button).hidden = !show;
  }));

  /* ===== 跳板机没有保存密码：密码为空时提交不关闭；「直接连接」不经跳板机 ===== */
  function setJump(busy) {
    const primary = $('[data-role="primary"]', jump);
    primary.disabled = busy;
    primary.classList.toggle('btn--busy', busy);
    $('[data-role="spin"]', primary).hidden = !busy;
    $('[data-role="label"]', primary).textContent = busy ? '正在连接' : '连接';
  }
  jump.addEventListener('submit', (event) => {
    // 表单里只有「连接」是提交按钮；「直接连接」「取消」是普通按钮
    event.preventDefault();
    if (jumpPw.value === '') {
      jumpPw.setAttribute('aria-invalid', 'true');
      jumpError.hidden = false;
      jumpPw.focus();
      return;
    }
    setJump(true);
    jumpTimer = setTimeout(() => jump.close('connect'), 700);
  });
  jumpPw.addEventListener('input', () => { jumpPw.setAttribute('aria-invalid', 'false'); jumpError.hidden = true; });
  jump.addEventListener('close', () => {
    clearTimeout(jumpTimer);
    jumpPw.value = '';
    jumpPw.type = 'password';
    setJump(false);
  });

  /* ===== 重命名：离开输入框时才提示错误，提交时焦点落到出错的地方 ===== */
  function validateName() {
    const bad = nameInput.value.trim() === '';
    nameInput.setAttribute('aria-invalid', String(bad));
    nameError.hidden = !bad;
    return !bad;
  }
  nameInput.addEventListener('input', () => { nameInput.setAttribute('aria-invalid', 'false'); nameError.hidden = true; });
  nameInput.addEventListener('blur', () => { if (nameInput.value !== nameInput.defaultValue) validateName(); });
  rename.addEventListener('submit', (event) => {
    const value = event.submitter ? event.submitter.value : 'save';
    if (value === 'save' && !validateName()) { event.preventDefault(); nameInput.focus(); }
  });

  /* ===== 入口 ===== */
  const OPEN = {
    ssh: () => { setSsh('idle'); open(ssh); },
    flow: () => { setSsh('idle'); open(ssh); },
    'ssh-failed': () => { pw.value = 'example-password'; setSsh('failed'); open(ssh); pw.select(); },
    'ssh-connecting': () => { pw.value = 'example-password'; setSsh('connecting'); open(ssh); },
    hostkey: () => open(hostkey),
    'hostkey-over-ssh': () => { pw.value = 'example-password'; setSsh('waiting'); open(ssh); open(hostkey); },
    jump: () => open(jump),
    delete: () => open(del),
    notice: () => open(notice),
    error: () => open(error),
    rename: () => { open(rename); nameInput.select(); },
    'rename-error': () => { open(rename); nameInput.value = ''; validateName(); },
    save: () => open(save),
    perm: () => open(perm),
  };
  $$('[data-open]').forEach((button) => button.addEventListener('click', () => {
    const run = OPEN[button.dataset.open];
    if (run) run();
  }));

  /* ===== 导出图片：?export=入口&accent=配色。背景加载完成后打开对话框，再通知导出脚本。 ===== */
  const exportId = params.get('export');
  if (exportId) document.documentElement.classList.add('exporting');
  applyBackdrop(() => {
    if (exportId && OPEN[exportId]) OPEN[exportId]();
    requestAnimationFrame(() => { window.__ready = true; });
  });

  // 截图范围：所有打开的对话框，四周各留 48
  window.__clip = () => {
    let left = Infinity; let top = Infinity; let right = -Infinity; let bottom = -Infinity;
    $$('dialog.dlg[open]').forEach((dlg) => {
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
