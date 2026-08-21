// 纯逻辑：分类 + 功能标签匹配判断。cat 为 'all' 或中文分类名；fns 为已选功能标签
// 的数组/Set（中文原值，AND 语义——item.functions 必须包含全部已选标签才算命中）。
// 顶层只放这个纯函数和 initFilter，DOM 操作全部包在 initFilter() 函数体内，
// 这样 node --test 才能直接 import 这个文件而不触发 document 引用。
export function matches(item, cat, fns) {
  if (cat !== 'all' && item.category !== cat) return false;
  const selected = fns instanceof Set ? [...fns] : Array.from(fns || []);
  return selected.every((fn) => item.functions.includes(fn));
}

export function initFilter() {
  const items = document.querySelectorAll('[data-fabric-item]');
  if (items.length === 0) return; // 只有列表页有这些节点，其它页直接跳过

  const catChips = document.querySelectorAll('[data-fabric-cat-chip]');
  const fnChips = document.querySelectorAll('[data-fabric-fn-chip]');
  const countEl = document.querySelector('[data-fabric-count]');
  const countSuffix = countEl?.dataset.fabricSuffix || '';
  const emptyEl = document.querySelector('[data-fabric-empty]');
  const clearBtn = document.querySelector('[data-fabric-clear]');

  // URLSearchParams 会自动 decode 整个参数值，Categories.astro / TechPanel.astro
  // 用 encodeURIComponent(中文名) 拼的 ?cat=、这里自己拼的 ?fn=（逗号分隔多个
  // encode 过的中文值）都能直接读回原始中文，不需要再手动 decodeURIComponent。
  const params = new URLSearchParams(location.search);
  let currentCat = params.get('cat') || 'all';
  let currentFns = new Set((params.get('fn') || '').split(',').map((s) => s.trim()).filter(Boolean));

  function updateChipUI() {
    catChips.forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.cat === currentCat);
    });
    fnChips.forEach((chip) => {
      chip.classList.toggle('is-active', currentFns.has(chip.dataset.fn));
    });
  }

  function applyFilter() {
    let visibleCount = 0;
    items.forEach((el) => {
      const item = { category: el.dataset.category, functions: (el.dataset.functions || '').split(',').filter(Boolean) };
      if (matches(item, currentCat, currentFns)) {
        if (el.hidden) {
          el.hidden = false;
          el.classList.remove('iw-fade-in');
          void el.offsetWidth; // 强制 reflow，让 class 重新加回去时动画能重新触发
          el.classList.add('iw-fade-in');
        }
        visibleCount++;
      } else {
        el.hidden = true;
        el.classList.remove('iw-fade-in');
      }
    });
    if (countEl) countEl.textContent = visibleCount + countSuffix;
    if (emptyEl) emptyEl.hidden = visibleCount > 0;
  }

  function syncUrl() {
    const p = new URLSearchParams(location.search);
    if (currentCat === 'all') p.delete('cat'); else p.set('cat', currentCat);
    if (currentFns.size === 0) p.delete('fn'); else p.set('fn', [...currentFns].join(','));
    const qs = p.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
  }

  catChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      currentCat = chip.dataset.cat;
      updateChipUI();
      applyFilter();
      syncUrl();
    });
  });

  fnChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const fn = chip.dataset.fn;
      if (currentFns.has(fn)) currentFns.delete(fn); else currentFns.add(fn);
      updateChipUI();
      applyFilter();
      syncUrl();
    });
  });

  clearBtn?.addEventListener('click', () => {
    currentCat = 'all';
    currentFns.clear();
    updateChipUI();
    applyFilter();
    syncUrl();
  });

  updateChipUI();
  applyFilter();
}
