// Three layers from one shader:
//   layer 0: charcoal background with wind-blown brush streaks
//   layer 1: the white ink bank and droplets, transparent elsewhere,
//            drawn in front of the character so he stands half in the ink.
//   layer 2: the wipe between comic panels: a charcoal bank rises over the
//            page, then the white bank floods back over it, like the landing.
const vert = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

const frag = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uLevel;   // 0 = resting bank, 1 = sunk off screen, negative = rising (-2.6 floods the screen)
uniform float uLayer;
uniform float uDark;    // layer 2: top of the charcoal bank (-1 hidden, 0.62 covers the screen)
uniform float uLight;   // layer 2: top of the white bank

float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash2(i), hash2(i+vec2(1,0)), u.x),
             mix(hash2(i+vec2(0,1)), hash2(i+vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++){ v += a*noise(p); p = p*2.03 + 17.0; a *= 0.5; }
  return v;
}
float smin(float a, float b, float k){
  float h = clamp(0.5 + 0.5*(b-a)/k, 0.0, 1.0);
  return mix(b, a, h) - k*h*(1.0-h);
}

float wind(vec2 p, float t){
  float c = cos(-0.18), s = sin(-0.18);
  vec2 q = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
  float warp = fbm(vec2(q.x*0.8 - t*0.05, q.y*2.0));
  float streak = fbm(vec2(q.x*1.1 - t*0.22, q.y*9.0 + warp*2.5));
  float big = fbm(vec2(q.x*0.5 - t*0.06, q.y*3.0));
  return smoothstep(0.45, 0.75, streak) * (0.5 + big);
}

float bank(vec2 p, float aspect, float base, float t){
  float d = p.y - (base + 0.02 + exp(-p.x*p.x*5.0)*0.06);
  for (int i = 0; i < 22; i++){
    float fi = float(i);
    float x = (fi/21.0 - 0.5) * aspect * 1.15;
    x += sin(t*0.25 + fi*1.7) * 0.025;
    float r = 0.035 + hash(fi*3.1)*0.06;
    float swell = exp(-x*x*5.0) * 0.07;
    float y = base + swell + sin(t*(0.7 + hash(fi)*0.8) + fi*2.3) * 0.012;
    d = smin(d, length(p - vec2(x, y)) - r, 0.045);
  }
  d += (fbm(p*vec2(14.0, 10.0) + vec2(0.0, -t*0.4)) - 0.5) * 0.035;
  return d;
}

float drops(vec2 p, float aspect, float base, float t){
  float d = 1.0;
  for (int i = 0; i < 12; i++){
    float fi = float(i);
    float period = 2.4 + hash(fi*7.3)*1.8;
    float ph = fract(t/period + hash(fi*1.9));
    float x0 = (hash(fi*4.7) - 0.5) * aspect * 0.55;
    float drift = (hash(fi*9.1) - 0.5) * 0.12;
    float h = 0.10 + hash(fi*2.2)*0.22;
    float y = base + 0.03 + h*4.0*ph*(1.0-ph);
    vec2 c = vec2(x0 + drift*ph, y);
    float r = (0.006 + hash(fi*5.5)*0.016) * (1.0 - 0.6*ph);
    vec2 q = p - c;
    float a = atan(q.y, q.x);
    float wob = 1.0 + 0.35*(noise(vec2(a*1.6 + fi, t*1.5)) - 0.5);
    d = min(d, length(q) - r*wob);
  }
  return d;
}

vec3 charcoal(vec2 p, vec2 uv, float t, float grain){
  vec3 col = vec3(0.114);
  col += vec3(0.095) * wind(p, t);
  col -= vec3(0.035) * smoothstep(0.55, 0.8, fbm(vec2(p.x*0.7 - t*0.03, p.y*5.0 + 3.0)));
  col *= 1.0 - 0.35*pow(length(uv - 0.5)*1.25, 2.0);
  return col + grain * 0.035;
}

void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = (gl_FragCoord.xy - 0.5*uRes) / uRes.y;
  float t = uTime;
  float grain = hash2(gl_FragCoord.xy + fract(t)*100.0) - 0.5;

  if (uLayer < 0.5) {
    gl_FragColor = vec4(charcoal(p, uv, t, grain), 1.0);
    return;
  }

  float px = 1.5 / uRes.y;
  vec3 paper = vec3(0.953, 0.945, 0.925) + grain * 0.03;

  if (uLayer > 1.5) {
    float dd = min(bank(p, aspect, uDark, t + 7.0), drops(p, aspect, uDark, t + 3.0));
    float md = 1.0 - smoothstep(-px, px, dd);
    float dl = min(bank(p, aspect, uLight, t), drops(p, aspect, uLight, t));
    float ml = 1.0 - smoothstep(-px, px, dl);
    float a = ml + md*(1.0 - ml);
    gl_FragColor = vec4(paper*ml + charcoal(p, uv, t, grain)*md*(1.0 - ml), a);
    return;
  }

  float base = -0.43 - uLevel*0.45;
  float d = min(bank(p, aspect, base, t), drops(p, aspect, base, t));
  float m = 1.0 - smoothstep(-px, px, d);
  gl_FragColor = vec4(paper * m, m);
}`;

export function initInk(canvas, layer = 0, state = { level: 1 }) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: layer >= 1, premultipliedAlpha: true });
  if (!gl) return null;

  const make = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, make(gl.VERTEX_SHADER, vert));
  gl.attachShader(prog, make(gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(prog);
  gl.useProgram(prog);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, 'uRes');
  const uTime = gl.getUniformLocation(prog, 'uTime');
  const uLevel = gl.getUniformLocation(prog, 'uLevel');
  const uDark = gl.getUniformLocation(prog, 'uDark');
  const uLight = gl.getUniformLocation(prog, 'uLight');
  let cleared = false;
  gl.uniform1f(gl.getUniformLocation(prog, 'uLayer'), layer);
  gl.clearColor(0, 0, 0, 0);

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();
  window.addEventListener('resize', resize);

  const start = performance.now();
  let raf;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    // skip the ink pass once it has sunk away
    if (state.paused) return;
    if (layer === 1 && state.level >= 0.999) { gl.clear(gl.COLOR_BUFFER_BIT); return; }
    if (layer === 2) {
      // only draw while a wipe is under way; 0..1 maps to hidden..covering
      const w = state.current();
      if (!w) { if (!cleared) { gl.clear(gl.COLOR_BUFFER_BIT); cleared = true; } return; }
      cleared = false;
      gl.uniform1f(uDark, -1 + 1.62 * w.dark);
      gl.uniform1f(uLight, -1 + 1.62 * w.light);
    }
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, (now - start) / 1000);
    gl.uniform1f(uLevel, state.level);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  raf = requestAnimationFrame(frame);

  return { state, stop: () => cancelAnimationFrame(raf) };
}
