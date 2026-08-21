// Hero 鼠标流体位移层（对标 noth.in：鼠标拖着布面走，画面被拽出液态涟漪再回弹）
//
// 机制（跟 noth.in bundle 里那套一样，只是不搬 three.js）：
//   现有 2D hero canvas 逐帧当纹理上传 → 低分辨率 ping-pong 流场（指针速度注入 +
//   每帧衰减）→ 显示 shader 按流场偏移 uv 采样源纹理。
// 位移只发生在显示这一层，hero-word.js 的 2D 逻辑一个字都不用改。
//
// 兜底：2D canvas 只在 WebGL 真起来之后才被藏（visibility:hidden，它照常在后台画）。
// 建不出上下文 / 编译失败 / context lost / 帧耗超标，全都把它放出来，画面零损失。

// ---- 手感三参数（改这三个就够，别动 shader） ----
// DECAY：流场每帧余量（按 60fps 算，不做时间归一——rAF 掉帧时回弹只是稍慢一点，无所谓）。
// 越大越"黏"，涟漪拖得越长。0.965 @60fps 算下来：0.33s 剩一半、0.6s 剩四分之一、1.1s 摊平
// ——"快扫一道 → 液态涟漪跟着走 → 慢慢摊平"。截图验的是形状（0.94 那版明显偏"脆"），
// 精确秒数在本机 headless 里量不准（截图本身有几百 ms 延迟），是按每帧衰减算的。
// 注意尾巴还受下面 DEADZONE 影响，两个一起决定回弹快慢。
const DECAY = 0.965;
// RADIUS：指针 splat 半径，视口宽的比例。越大越像"整片布被带走"，越小越像"手指划水"。
const RADIUS = 0.09;
// STRENGTH：最大位移量，视口宽的比例。0.04 @1600px ≈ 64px 峰值位移。
const STRENGTH = 0.04;

// 以下是配套量，一般不用调
// 流场分辨率：128×72 时一个 texel 摊到 12.5px，双线性插值的折线感会让字边出现硬拐角
// （截图实锤），256×144 摊到 6px 就看不出来了，开销仍可忽略
const FLOW_W = 256, FLOW_H = 144;
const DEADZONE = 0.004;           // 每帧额外减掉的死区：RGBA8 量化下靠纯乘法回不到 0，会留一层永久残影
const VEL_SCALE = 14;             // 指针速度（帧间位移 / 视口宽）→ 流场强度
const VEL_MAX = 1.0;              // 单帧注入上限：鼠标瞬移/切窗口回来时不炸
const DISPERSE = 0.018;           // RGB 色散：峰值位移下 R/B 各错开约 1px。再大就成 RGB-split 故障风了
const DEGRADE_MS = 8;             // 帧耗 EMA 红线（同 hero-word 的口径）
const DEGRADE_WARMUP = 120;

const GL_ATTRS = {
  alpha: true, premultipliedAlpha: true, antialias: false,
  depth: false, stencil: false, preserveDrawingBuffer: false,
};

const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() { v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;

// 流场：flow = flow*decay - 死区 + 高斯 splat。RG 通道存 [-1,1] 编码成 [0,1]。
const FLOW_FS = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_flow;
uniform vec2 u_point;   // splat 圆心（uv，原点左下）
uniform vec2 u_vel;     // 本帧注入的速度向量
uniform float u_ar;     // h/w：把 y 折算成"视口宽"单位，斜向扫动才不被拉伸
uniform float u_radius;
void main() {
  vec2 f = texture2D(u_flow, v_uv).rg * 2.0 - 1.0;
  f *= ${DECAY.toFixed(4)};
  f = sign(f) * max(abs(f) - ${DEADZONE.toFixed(5)}, 0.0);
  vec2 d = (v_uv - u_point) * vec2(1.0, u_ar);
  f += u_vel * exp(-dot(d, d) / (u_radius * u_radius));
  gl_FragColor = vec4(clamp(f, -1.0, 1.0) * 0.5 + 0.5, 0.0, 1.0);
}`;

// 显示：uv' = uv - flow*strength，采样源纹理。源是 canvas，纹理原点在左上，要翻 y。
const DISP_FS = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_src;
uniform sampler2D u_flow;
uniform vec2 u_amp;     // (STRENGTH, STRENGTH*w/h)：两轴等像素位移
void main() {
  vec2 off = (texture2D(u_flow, v_uv).rg * 2.0 - 1.0) * u_amp;
  vec2 tuv = vec2(v_uv.x, 1.0 - v_uv.y) + vec2(-off.x, off.y);
  vec2 step = vec2(-off.x, off.y) * ${DISPERSE.toFixed(4)};
  vec4 c = texture2D(u_src, tuv);
  gl_FragColor = vec4(
    texture2D(u_src, tuv + step).r,
    c.g,
    texture2D(u_src, tuv - step).b,
    c.a);
}`;

// 指针帧间位移（px）→ 流场注入向量（uv，原点左下）。按模长限幅，方向不变。
export function injectVel(dxPx, dyPx, widthPx) {
  if (!widthPx) return [0, 0];
  let vx = (dxPx / widthPx) * VEL_SCALE;
  let vy = (-dyPx / widthPx) * VEL_SCALE; // 屏幕 y 向下、uv y 向上
  const m = Math.hypot(vx, vy);
  if (m > VEL_MAX) { vx = (vx / m) * VEL_MAX; vy = (vy / m) * VEL_MAX; }
  return [vx, vy];
}

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
  return s;
}

function program(gl, vs, fs) {
  const v = compile(gl, gl.VERTEX_SHADER, vs), f = compile(gl, gl.FRAGMENT_SHADER, fs);
  if (!v || !f) return null;
  const p = gl.createProgram();
  gl.attachShader(p, v); gl.attachShader(p, f);
  gl.bindAttribLocation(p, 0, 'a_pos'); // 两个 program 都钉在 0 号槽，顶点属性设一次就够
  gl.linkProgram(p);
  gl.deleteShader(v); gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { gl.deleteProgram(p); return null; }
  return p;
}

export class IwHeroGL {
  constructor(canvas, src) {
    this.c = canvas; this.src = src;
    this.ok = false; this.dead = false; this.raf = 0;
    this.px = 0.5; this.py = 0.5; this.dx = 0; this.dy = 0; this.moved = false;
    this.w = 0; this.h = 0; this.texW = 0; this.texH = 0;
    this.ema = 0; this.frames = 0; this.visible = true;

    this.gl = canvas.getContext('webgl', GL_ATTRS)
      || canvas.getContext('experimental-webgl', GL_ATTRS);
    if (!this.gl || !this.init()) return;
    this.ok = true;

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.pause(); });
    canvas.addEventListener('webglcontextrestored', () => {
      if (!this.dead && this.init()) this.resume();
    });
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }).observe(canvas);
    // 指针挂 window：canvas 是 pointer-events:none，按钮照样可点
    addEventListener('pointermove', (e) => this.onPointer(e), { passive: true });
    this.resume();
  }

  init() {
    const gl = this.gl;
    const flowP = program(gl, VERT, FLOW_FS), dispP = program(gl, VERT, DISP_FS);
    if (!flowP || !dispP) return false;
    this.flowP = flowP; this.dispP = dispP;
    this.uFlow = {
      flow: gl.getUniformLocation(flowP, 'u_flow'), point: gl.getUniformLocation(flowP, 'u_point'),
      vel: gl.getUniformLocation(flowP, 'u_vel'), ar: gl.getUniformLocation(flowP, 'u_ar'),
      radius: gl.getUniformLocation(flowP, 'u_radius'),
    };
    this.uDisp = {
      src: gl.getUniformLocation(dispP, 'u_src'), flow: gl.getUniformLocation(dispP, 'u_flow'),
      amp: gl.getUniformLocation(dispP, 'u_amp'),
    };

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    // 源纹理按 premultiplied 上传，输出也是 premultiplied（跟 context 属性对齐）
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    const mkTex = (w, h) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      // NPOT 纹理在 WebGL1 下必须 CLAMP_TO_EDGE + 无 mipmap
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      return t;
    };
    this.srcTex = mkTex(0, 0);
    this.texW = this.texH = 0;

    this.fbo = []; this.tex = [];
    for (let i = 0; i < 2; i++) {
      const t = mkTex(FLOW_W, FLOW_H);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false;
      gl.viewport(0, 0, FLOW_W, FLOW_H);
      gl.clearColor(0.5, 0.5, 0, 1); // 编码后的零流场
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.fbo.push(f); this.tex.push(t);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.cur = 0;
    return true;
  }

  onPointer(e) {
    const r = this.c.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (this.seen) { this.dx += x - this.lastX; this.dy += y - this.lastY; }
    this.lastX = x; this.lastY = y; this.seen = true;
    this.px = x / r.width; this.py = 1 - y / r.height;
    this.moved = true;
  }

  resize() {
    const w = this.c.clientWidth | 0, h = this.c.clientHeight | 0;
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    this.c.width = w; this.c.height = h; // DPR 定 1，跟 hero-word 的源画布 1:1
  }

  // 源纹理上传：接受 canvas 或 video。将来 hero 换成视频素材，这里传 video 元素即可，
  // 其余逻辑一行不用改（video 的 videoWidth/Height 走同一条尺寸判断）。
  uploadSource(el) {
    const gl = this.gl;
    const w = el.videoWidth || el.width, h = el.videoHeight || el.height;
    if (!w || !h) return false;
    gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
    if (w !== this.texW || h !== this.texH) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
      this.texW = w; this.texH = h;
    } else {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, el);
    }
    return true;
  }

  render() {
    const gl = this.gl;
    this.resize();
    if (!this.w || !this.h || !this.uploadSource(this.src)) return;

    let vx = 0, vy = 0;
    if (this.moved) {
      [vx, vy] = injectVel(this.dx, this.dy, this.w);
      this.dx = this.dy = 0; this.moved = false;
    }

    // 1) 流场推进（ping-pong）
    const dst = 1 - this.cur;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[dst]);
    gl.viewport(0, 0, FLOW_W, FLOW_H);
    gl.useProgram(this.flowP);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[this.cur]);
    gl.uniform1i(this.uFlow.flow, 0);
    gl.uniform2f(this.uFlow.point, this.px, this.py);
    gl.uniform2f(this.uFlow.vel, vx, vy);
    gl.uniform1f(this.uFlow.ar, this.h / this.w);
    gl.uniform1f(this.uFlow.radius, RADIUS);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.cur = dst;

    // 2) 位移显示
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.dispP);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
    gl.uniform1i(this.uDisp.src, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[this.cur]);
    gl.uniform1i(this.uDisp.flow, 1);
    gl.uniform2f(this.uDisp.amp, STRENGTH, STRENGTH * this.w / this.h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  frame() {
    // 滚出首屏就整帧跳过：hero-word 那边同样有 IntersectionObserver，两层一起停，
    // 长页面滚动时不会白烧一次全屏纹理上传
    if (this.visible) {
      const t0 = performance.now();
      this.render();
      const cost = performance.now() - t0;
      this.ema = this.ema === 0 ? cost : this.ema * 0.95 + cost * 0.05;
      this.frames++;
      window.__iwGlStats = { ema: this.ema, frames: this.frames, alive: !this.dead };
      // 单向降级：这层只是锦上添花，跑不动就整层撤掉、2D 原样接管
      if (this.frames > DEGRADE_WARMUP && this.ema > DEGRADE_MS) { this.destroy(); return; }
    }
    this.raf = requestAnimationFrame(() => this.frame());
  }

  pause() {
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.c.style.visibility = 'hidden';
    this.src.style.visibility = '';
  }

  resume() {
    this.c.style.visibility = '';
    this.src.style.visibility = 'hidden'; // 2D 照常画，只是不参与合成——它现在是纹理源
    this.ema = 0; this.frames = 0;
    if (!this.raf) this.raf = requestAnimationFrame(() => this.frame());
  }

  destroy() {
    this.dead = true;
    this.pause();
    this.c.style.display = 'none';
  }
}

export function initHeroGL(selector = 'canvas[data-iw-hero-gl]') {
  const canvas = document.querySelector(selector);
  const src = document.querySelector('canvas[data-gl-source]');
  if (!canvas || !src || !canvas.getContext) return null;
  let inst = null;
  // reduced-motion 直接不启动
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    try { inst = new IwHeroGL(canvas, src); } catch (e) { inst = null; }
  }
  // 没起来就把这块空 canvas 收走（2D 那块从头到尾没被藏过，画面原样）
  if (!inst || !inst.ok) { canvas.style.display = 'none'; return null; }
  return inst;
}
