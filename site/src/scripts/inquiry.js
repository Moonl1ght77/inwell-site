// 询盘单：localStorage 存清单，Header 徽标 + 联系页清单渲染 + 表单提交（演示模式）。
// 不 import i18n/t.js —— t.js 会 import JSON（Vite 打包没问题，但 `node --test`
// 直接跑这个文件时 Node 对无 import attribute 的 JSON import 会直接报错）。
// 需要的翻译文案改由 Astro 端算好塞进 data-* 属性（data-empty-text / data-ok-text /
// data-fail-text / data-added-text），这里只读属性，模块顶层零 import，addItem/
// removeItem 才能被 inquiry.test.js 在纯 node 环境直接 import 断言。
const KEY = 'iw-inquiry';
const getLang = () => document.documentElement.lang || 'en';
const localePath = (lang, path) => (lang === 'en' ? path : `/${lang}${path}`);

const list = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
};
const save = (l) => {
  localStorage.setItem(KEY, JSON.stringify(l));
  badge();
};
const badge = () => {
  document.querySelectorAll('[data-iw-inquiry-count]').forEach((el) => {
    const n = list().length;
    el.textContent = n;
    el.hidden = n === 0;
  });
};

// 纯函数：去重添加 / 按 handle 删除。不碰 localStorage/DOM，供 inquiry.test.js 直接测。
export function addItem(l, item) {
  return l.some((i) => i.handle === item.handle) ? l : [...l, item];
}
export function removeItem(l, handle) {
  return l.filter((i) => i.handle !== handle);
}

function buildRow(item) {
  const row = document.createElement('div');
  row.className = 'iw-inquiry-row';
  row.setAttribute('data-iw-inquiry-row', '');

  if (item.img) {
    const img = document.createElement('img');
    img.src = item.img;
    img.alt = '';
    img.loading = 'lazy';
    img.className = 'iw-inquiry-thumb';
    row.appendChild(img);
  } else {
    const ph = document.createElement('span');
    ph.className = 'iw-inquiry-thumb iw-inquiry-thumb--ph';
    ph.setAttribute('aria-hidden', 'true');
    row.appendChild(ph);
  }

  const link = document.createElement('a');
  link.className = 'iw-inquiry-title';
  link.href = localePath(getLang(), `/fabrics/${item.handle}`);
  link.textContent = item.title;
  row.appendChild(link);

  const rm = document.createElement('button');
  rm.type = 'button';
  rm.className = 'iw-inquiry-remove';
  rm.setAttribute('data-iw-remove-inquiry', '');
  rm.dataset.handle = item.handle;
  rm.setAttribute('aria-label', 'Remove');
  rm.textContent = '×';
  row.appendChild(rm);

  return row;
}

function render(box) {
  box.innerHTML = '';
  const items = list();
  if (items.length === 0) {
    const p = document.createElement('p');
    p.className = 'iw-inquiry-empty';
    p.textContent = box.dataset.emptyText || '';
    box.appendChild(p);
    return;
  }
  items.forEach((item) => box.appendChild(buildRow(item)));
}

function renderEmptyIfNeeded() {
  const box = document.querySelector('[data-iw-inquiry-render]');
  if (box && list().length === 0) render(box);
}

function fillProducts(form) {
  const field = form.querySelector('[data-iw-products-field]');
  if (field) field.value = list().map((i) => `${i.title} (${i.handle})`).join('\n');
}

function showMsg(form, kind) {
  const msg = document.querySelector('[data-iw-form-msg]');
  if (!msg) return;
  msg.hidden = false;
  msg.textContent = kind === 'ok' ? msg.dataset.okText || '' : msg.dataset.failText || '';
  msg.classList.toggle('iw-contact-msg--error', kind !== 'ok');
}

export function initInquiry() {
  badge();

  document.addEventListener('click', (e) => {
    const add = e.target.closest('[data-iw-add-inquiry]');
    if (add) {
      const item = { handle: add.dataset.handle, title: add.dataset.title, img: add.dataset.img || '' };
      save(addItem(list(), item));
      add.dataset.orig ??= add.textContent;
      add.textContent = add.dataset.addedText || 'Added ✓';
      setTimeout(() => {
        add.textContent = add.dataset.orig;
      }, 1600);
      return;
    }
    const rm = e.target.closest('[data-iw-remove-inquiry]');
    if (rm) {
      save(removeItem(list(), rm.dataset.handle));
      rm.closest('[data-iw-inquiry-row]')?.remove();
      renderEmptyIfNeeded();
    }
  });

  const box = document.querySelector('[data-iw-inquiry-render]');
  if (box) render(box);

  const form = document.querySelector('[data-iw-inquiry-form]');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (form.querySelector('.iw-hp')?.value) return; // 蜜罐命中，静默丢弃，不弹成功提示
      fillProducts(form);
      // 阶段 7 接真接口；演示期本地打印 + 显示成功提示
      console.log('[inquiry payload]', Object.fromEntries(new FormData(form)));
      showMsg(form, 'ok');
      form.reset();
    });
  }
}
