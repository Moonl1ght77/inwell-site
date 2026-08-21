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

function buildRow(item, removeLabel) {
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
  rm.setAttribute('aria-label', removeLabel || 'Remove');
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
  items.forEach((item) => box.appendChild(buildRow(item, box.dataset.removeLabel)));
}

function renderEmptyIfNeeded() {
  const box = document.querySelector('[data-iw-inquiry-render]');
  if (box && list().length === 0) render(box);
}

// 提交成功后清空询盘清单：localStorage 清空 + 徽标更新（save 里已带）+ 联系页清单重渲染。
function clearInquiryList() {
  save([]);
  const box = document.querySelector('[data-iw-inquiry-render]');
  if (box) render(box);
}

function fillProducts(form) {
  const field = form.querySelector('[data-iw-products-field]');
  if (field) field.value = list().map((i) => `${i.title} (${i.handle})`).join('\n');
}

function showMsg(form, kind) {
  const msg = document.querySelector('[data-iw-form-msg]');
  if (!msg) return;
  msg.hidden = false;
  const textByKind = { ok: msg.dataset.okText, tooMany: msg.dataset.tooManyText, fail: msg.dataset.failText };
  msg.textContent = textByKind[kind] || msg.dataset.failText || '';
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

      if (form.querySelector('.iw-hp')?.value) {
        // 蜜罐命中：服务端也是原地假装成功、不处理；前端不发请求但照样给"成功"反馈，
        // 免得浏览器自动填充误触这个隐藏字段时，用户以为点了提交没反应。
        showMsg(form, 'ok');
        form.reset();
        return;
      }

      fillProducts(form);
      const payload = new FormData(form);
      const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';

      fetch(form.action, { method: 'POST', body: new URLSearchParams(payload) })
        .then((res) => {
          if (res.ok) {
            showMsg(form, 'ok');
            form.reset();
            clearInquiryList();
          } else if (res.status === 429) {
            showMsg(form, 'tooMany');
          } else {
            throw new Error('request_failed');
          }
        })
        .catch(() => {
          // 本地 dev 没起询盘接口是预期情况（阶段 7 部署后才有）：照旧打印 payload 演示 + 显示成功词条。
          // 线上真失败才显示失败词条。
          if (isLocal) {
            console.log('[inquiry payload]', Object.fromEntries(payload));
            showMsg(form, 'ok');
            form.reset();
          } else {
            showMsg(form, 'fail');
          }
        });
    });
  }
}
