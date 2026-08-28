// 分类 3D 环形轮播（首页 Explore by Category）。
// SSR 基态是静态横排卡；本模块仅在非 reduced-motion 时把它升级成 CSS 3D 环：
// 缓慢自转 + 前清后虚的景深 + 拖动甩转惯性。卡片始终是真 <a>，
// 拖动距离超过阈值时抑制 click，防止甩环误触发跳转。
const AUTO_DEG_S = 6; // 自转速度：60s 一圈
const MAX_VEL = 260; // 甩出去的角速度上限（deg/s）

export function initCategoryRing() {
  const stage = document.querySelector('[data-iw-ring]');
  if (!stage) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const cards = Array.from(stage.querySelectorAll('.iw-ring-card'));
  const n = cards.length;
  if (n < 3) return;

  // 触屏降档：变化的 blur 每帧都逼浏览器重栅格化整张照片卡，高光扫面每帧改
  // 渐变变量同理——8 卡×60fps 手机 GPU 扛不住（Joe iPhone 实测掉帧）。降档后
  // 只留 transform/opacity/zIndex（合成器友好），景深靠透明度+近大远小撑。
  const lite = window.matchMedia('(pointer: coarse)').matches;

  const scene = stage.closest('.iw-ring-scene');
  scene.classList.add('is-3d');

  const step = 360 / n;
  let angle = 0;
  let vel = AUTO_DEG_S;
  let dragging = false;
  let lastX = 0;
  let movedTotal = 0;
  let focusIndex = null;
  let last = performance.now();

  const norm = (a) => ((a % 360) + 360) % 360;

  const ringRadius = () => {
    const v = parseFloat(getComputedStyle(stage).getPropertyValue('--iw-ring-r'));
    return Number.isFinite(v) ? v : 460;
  };

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    if (focusIndex !== null) {
      // 键盘聚焦某张卡：把它转到正面，暂停自转
      const target = -focusIndex * step;
      let diff = norm(target - angle);
      if (diff > 180) diff -= 360;
      angle += diff * Math.min(1, dt * 6);
      vel = 0;
    } else if (!dragging) {
      vel += (AUTO_DEG_S - vel) * Math.min(1, dt * 1.6); // 惯性衰减回自转速度
      angle += vel * dt;
    }

    const r = ringRadius();
    for (let i = 0; i < n; i++) {
      const a = angle + i * step;
      const rad = (a * Math.PI) / 180;
      const depth = Math.cos(rad); // 1 = 正面，-1 = 背面
      const t = (depth + 1) / 2;
      const blur = Math.round((1 - t) * 7) / 2; // 0–3.5px，量化半像素防反复光栅化
      const el = cards[i];
      // 正面卡 scale 突出（0.92→1.08），近大远小强化环的进深
      const scale = (0.92 + t * 0.16).toFixed(3);
      el.style.transform = `rotateY(${a}deg) translateZ(${r}px) scale(${scale})`;
      // 白底景深：远卡靠透明度淡进白底 + 虚化，不压暗（压暗在白底上发脏）
      el.style.opacity = (0.38 + t * 0.62).toFixed(3);
      el.style.zIndex = String(100 + Math.round(depth * 100));
      el.style.pointerEvents = depth > 0.05 ? 'auto' : 'none';
      if (lite) continue; // 触屏：blur/扫光不上，见顶部降档注释
      el.style.filter = `blur(${blur}px)`;
      // 世界坐标固定光源：卡转到右前方（a≈45°）闪一道斜向高光扫面，正面/背面归零
      const sheen = depth > 0 ? Math.max(0, Math.sin(rad * 2)) : 0;
      el.style.setProperty('--iw-so', (sheen * 0.45).toFixed(3));
      el.style.setProperty('--iw-sx', `${(-Math.sin(rad) * 70).toFixed(1)}%`);
    }
    requestAnimationFrame(frame);
  }

  // 不用 setPointerCapture：捕获会把 click 重定向到舞台层，<a> 永远收不到点击。
  // move/up 挂 window，纯点击（位移 ≤8px）原样穿透给卡片链接。
  stage.addEventListener('pointerdown', (e) => {
    dragging = true;
    focusIndex = null;
    lastX = e.clientX;
    movedTotal = 0;
    vel = 0;
  });

  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    movedTotal += Math.abs(dx);
    angle += dx * 0.28;
    const instVel = (dx * 0.28) / (1 / 60);
    vel = Math.max(-MAX_VEL, Math.min(MAX_VEL, vel * 0.7 + instVel * 0.3));
  });

  const endDrag = () => {
    dragging = false;
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  // 拖过就不算点击——捕获阶段拦掉 <a> 的跳转
  stage.addEventListener(
    'click',
    (e) => {
      if (movedTotal > 8) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );

  // 键盘可达：Tab 到哪张卡，环转到哪张
  cards.forEach((el, i) => {
    el.addEventListener('focus', () => {
      focusIndex = i;
    });
    el.addEventListener('blur', () => {
      if (focusIndex === i) focusIndex = null;
    });
  });

  requestAnimationFrame(frame);
}
