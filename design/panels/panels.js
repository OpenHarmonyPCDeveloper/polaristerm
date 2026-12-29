/* 「其余面板」设计稿的交互。两个页面共用：panels.html（骨架、文件传输、端口转发、网络工具箱、ACP 接入、会话录制、
   远程桌面、诊断导出）和 devenv.html（开发环境、HUE 容器引擎、软件中心）。
   约定与前面几块相同：
   - 左边演示列表的每一项是 data-view（显示哪个画面），可以再带 data-open（打开哪个对话框）、data-state（画面的状态）。
   - 画面里带 data-when 的元素只在指定的状态下显示。网址里用 state= 指定状态（导出图片时用），默认是 default。
   - 带状态的页签（传输中、已完成、失败）带 data-goto：点它显示页签对应的状态，选中的是当前状态的那一个。
   - 对话框是原生的 <dialog>。data-dismiss 写点遮罩时的做法：close 关闭，keep 填写过内容后不关闭并说明原因，none 不关闭。
     对话框的表单里只有主按钮是提交按钮（type="submit"），其余都是普通按钮。 */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const byId = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const exportId = params.get('export');
const exporting = params.has('export');

/* ===== 配色 ===== */
const ACCENTS = ['graphite', 'midnight', 'onedark', 'dracula', 'nord', 'solarized', 'light'];
const wanted = params.get('accent');
document.documentElement.dataset.accent = ACCENTS.includes(wanted) ? wanted : 'graphite';
function markAccent() {
  $$('.picker button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.accent || 'graphite') === document.documentElement.dataset.accent)));
}
$$('.picker button').forEach((b) => b.addEventListener('click', () => {
  document.documentElement.dataset.accent = b.dataset.accent || 'graphite';
  markAccent();
}));

/* ===== 每次关闭对话框，左下角记下返回值 ===== */
function note(text) {
  const chip = byId('log');
  if (!chip) return;
  byId('log-text').textContent = text;
  chip.hidden = false;
}

/* ===== 画面与状态 ===== */
function show(id, state = 'default') {
  $$('.toast').forEach((toast) => { toast.hidden = true; });
  $$('.view').forEach((view) => {
    view.hidden = view.dataset.view !== id;
    if (view.hidden) return;
    view.dataset.state = state;
    $$('[data-when]', view).forEach((el) => { el.hidden = !el.dataset.when.split(' ').includes(state); });
    // 带状态的页签（传输中、已完成、失败）：选中的是当前状态的那一个；data-state 里可以写几个状态，用空格分开
    $$('[role="tab"][data-state]', view).forEach((tab) => tab.setAttribute('aria-selected', String(tab.dataset.state.split(' ').includes(state))));
  });
  $$('dialog.dlg[open]').forEach((dialog) => dialog.close('cancel'));
}

/* 点了以后会自己往下走的画面：拉取进行中，过一会儿变成拉取完成 */
const AUTO = { 'hue|pull': 'pulled' };

/* ===== 对话框 ===== */
function keepHint(dialog) {
  const hint = $('[data-role="hint"]', dialog);
  if (!hint) return;
  hint.textContent = hint.dataset.keep || '';
  hint.classList.add('is-on');
}
/* 填写过内容：带 data-track 的输入框的值和打开时不一样 */
function typed(dialog) { return $$('[data-track]', dialog).some((input) => input.value.trim() !== '' && input.value !== input.defaultValue); }
function outside(dialog, event) {
  const r = dialog.getBoundingClientRect();
  return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
}
/* 表单提交后的处理，按对话框的 id。返回 false 表示不关闭。 */
const ON_SUBMIT = {
  // 重命名录制文件：名称为空时不关闭，输入框下面说明怎么改
  'dlg-rename'(dialog, value) {
    if (value !== 'save') return true;
    const input = $('input', dialog);
    const empty = input.value.trim() === '';
    input.setAttribute('aria-invalid', String(empty));
    $('.dlg-error', dialog).hidden = !empty;
    return !empty;
  },
};
/* 对话框关闭以后的处理，按对话框的 id。参数是关闭时带回的值。 */
const ON_CLOSE = {
  // 环境变量页的确认框：不保存回到没有修改的样子，保存给出已保存的回执
  'dlg-env-unsaved'(value) { show('de-env', value === 'save' ? 'saved' : 'default'); },
};
$$('dialog.dlg').forEach((dialog) => {
  dialog.addEventListener('click', (event) => {
    const closer = event.target.closest('[data-close]');
    if (closer) { event.preventDefault(); dialog.close(closer.value || 'cancel'); return; }
    if (event.target === dialog && outside(dialog, event)) {
      if (dialog.dataset.dismiss === 'none') return;
      if (dialog.dataset.dismiss === 'keep' && typed(dialog)) keepHint(dialog); else dialog.close('cancel');
    }
  });
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); dialog.close('cancel'); });
  dialog.addEventListener('submit', (event) => {
    event.preventDefault();
    const submitter = event.submitter;
    const value = submitter ? submitter.value : 'confirm';
    const handler = ON_SUBMIT[dialog.id];
    if (handler ? handler(dialog, value, submitter) !== false : true) dialog.close(value);
  });
  dialog.addEventListener('close', () => {
    note(`${dialog.dataset.name || dialog.id}：${dialog.returnValue || '关闭'}`);
    const after = ON_CLOSE[dialog.id];
    if (after && dialog.returnValue && dialog.returnValue !== 'cancel') after(dialog.returnValue);
    // 确认以后在触发它的按钮旁边给一句回执（data-receipt-on-close 写回执的编号）；取消或直接关闭不给
    const receiptId = dialog.dataset.receiptOnClose;
    if (receiptId && dialog.returnValue && dialog.returnValue !== 'cancel') showReceipt(byId(receiptId), 3000);
  });
});
function openDialog(id) {
  $$('.menu:popover-open').forEach((menu) => menu.hidePopover());
  const dialog = byId(id);
  if (dialog && !dialog.open) dialog.showModal();
}
function showReceipt(receipt, ms) {
  if (!receipt) return;
  receipt.hidden = false;
  note(receipt.textContent.trim());
  setTimeout(() => { receipt.hidden = true; }, ms);
}

/* ===== 交互 ===== */
/* 导出图片时（网址里带 export=）不等待，直接执行，画面一打开就是最终的样子 */
function later(fn, ms) { if (exporting) { fn(); return 0; } return setTimeout(fn, ms); }
/* 带进度的任务：点「取消」以后停在当前进度，换成已取消的说明，下面补一行停止时已经得到的结果 */
function cancelProgress(box) {
  if (!box) return;
  const text = $('[data-count]', box);
  if (text) text.textContent = '已取消';
  $$('[data-progress-cancel]', box).forEach((button) => { button.hidden = true; });
  // 结果行可能和状态条并排，也可能在状态条所在容器的里面
  const rows = [...$$('[data-when]', box.parentElement), ...$$('[data-when]', box)];
  [...new Set(rows)].forEach((el) => { if (el !== box) el.hidden = !el.dataset.when.split(' ').includes('cancelled'); });
}
document.addEventListener('click', (event) => {
  // 画面自己（section.view）也带 data-view，点在画面的空白处不算点了一个入口
  const target = event.target.closest('[data-view]:not(.view), [data-open], [data-copy], [data-receipt], [data-toast], [data-reveal], [data-invalid], [data-toggle], [data-progress-cancel], [role="tab"][data-panel]');
  if (!target) return;
  const d = target.dataset;
  if (d.view !== undefined) {
    // 页签带 data-goto：点它显示页签对应的状态
    const next = d.goto || d.state || 'default';
    show(d.view, next);
    if (d.open) later(() => openDialog(d.open), 60);
    const auto = AUTO[`${d.view}|${next}`];
    if (auto && !exporting) setTimeout(() => { if ($('.view:not([hidden])')?.dataset.view === d.view) show(d.view, auto); }, 2600);
  } else if (d.open) openDialog(d.open);
  if (target.matches('[role="tab"][data-panel]')) {
    const list = target.closest('[role="tablist"]');
    $$('[role="tab"]', list).forEach((tab) => tab.setAttribute('aria-selected', String(tab === target)));
    $$('[data-tab-panel]', target.closest('.view')).forEach((pane) => { pane.hidden = pane.dataset.tabPanel !== d.panel; });
  }
  if (d.copy !== undefined) {
    const label = target.innerHTML;
    target.textContent = '已复制';
    target.setAttribute('aria-label', '已复制');
    setTimeout(() => { target.innerHTML = label; target.removeAttribute('aria-label'); }, 3000);
  }
  if (d.receipt) showReceipt(byId(d.receipt), Number(d.receiptMs || 3000));
  if (d.toast) {
    const toast = byId(d.toast);
    toast.hidden = false;
    note(toast.textContent.trim());
    setTimeout(() => { toast.hidden = true; }, Number(d.toastMs || 6000));
  }
  if (d.reveal) byId(d.reveal).hidden = false;
  // 打开或收起一个菜单（窗口的「帮助」菜单）
  if (d.toggle) { const menu = byId(d.toggle); menu.hidden = !menu.hidden; target.setAttribute('aria-expanded', String(!menu.hidden)); }
  // 出错的输入框：标成无效（规范第四节第 6 条）
  if (d.invalid) byId(d.invalid).setAttribute('aria-invalid', 'true');
  if (target.hasAttribute('data-progress-cancel')) cancelProgress(target.closest('[data-when]'));
});

/* ===== 启动 ===== */
markAccent();
show(exportId || 'frame', params.get('state') || 'default');
if (exporting) {
  document.body.classList.add('exporting');
  if (params.get('open')) later(() => openDialog(params.get('open')), 60);
}
window.__clip = () => {
  const pad = 16;
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.floor(r.left - pad), y: Math.floor(r.top - pad), width: Math.ceil(r.width + pad * 2), height: Math.ceil(r.height + pad * 2) };
  };
  const dialog = $('dialog.dlg[open]');
  if (dialog) return rect(dialog);
  const view = $('.view:not([hidden])') || $('.app');
  const panel = $('.pnl', view);
  if (panel) { const r = rect(panel); return { ...r, x: r.x - 200, width: r.width + 200 }; }
  // 占满主区的画面（远程桌面、诊断导出）连同窗口的标题栏一起截
  const app = view.closest('.app');
  return rect(app || view);
};
const ready = () => { window.__ready = true; };
document.fonts.ready.then(ready);
setTimeout(ready, 1500);
