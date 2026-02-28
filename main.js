const canvas = document.getElementById("game");
const gl = canvas.getContext("webgl");

if (!gl) {
  document.body.innerHTML = "<h2 style='color:white;padding:20px'>当前浏览器不支持 WebGL。</h2>";
  throw new Error("WebGL unsupported");
}

const speedEl = document.getElementById("speed");
const lapsEl = document.getElementById("laps");

const vertexSrc = `
attribute vec3 a_position;
attribute vec3 a_normal;
uniform mat4 u_model;
uniform mat4 u_view;
uniform mat4 u_proj;
uniform vec3 u_lightDir;
uniform vec3 u_color;
varying vec3 v_color;
void main() {
  vec3 normal = normalize(mat3(u_model) * a_normal);
  float diffuse = max(dot(normal, normalize(u_lightDir)), 0.2);
  v_color = u_color * diffuse;
  gl_Position = u_proj * u_view * u_model * vec4(a_position, 1.0);
}
`;

const fragmentSrc = `
precision mediump float;
varying vec3 v_color;
void main() {
  gl_FragColor = vec4(v_color, 1.0);
}
`;

function compileShader(type, src) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

function createProgram(vsSrc, fsSrc) {
  const program = gl.createProgram();
  gl.attachShader(program, compileShader(gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(program, compileShader(gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  return program;
}

const program = createProgram(vertexSrc, fragmentSrc);
gl.useProgram(program);

const loc = {
  pos: gl.getAttribLocation(program, "a_position"),
  normal: gl.getAttribLocation(program, "a_normal"),
  model: gl.getUniformLocation(program, "u_model"),
  view: gl.getUniformLocation(program, "u_view"),
  proj: gl.getUniformLocation(program, "u_proj"),
  lightDir: gl.getUniformLocation(program, "u_lightDir"),
  color: gl.getUniformLocation(program, "u_color"),
};

function mat4Identity() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}
function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      out[c + r * 4] =
        a[r * 4] * b[c] +
        a[r * 4 + 1] * b[c + 4] +
        a[r * 4 + 2] * b[c + 8] +
        a[r * 4 + 3] * b[c + 12];
    }
  }
  return out;
}
function mat4Perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}
function mat4Translate(x, y, z) {
  const m = mat4Identity();
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
}
function mat4Scale(x, y, z) {
  const m = mat4Identity();
  m[0] = x;
  m[5] = y;
  m[10] = z;
  return m;
}
function mat4RotateY(rad) {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return new Float32Array([
    c, 0, -s, 0,
    0, 1, 0, 0,
    s, 0, c, 0,
    0, 0, 0, 1,
  ]);
}
function mat4LookAt(eye, center, up) {
  const zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
  const zLen = Math.hypot(zx, zy, zz) || 1;
  const z0 = zx / zLen, z1 = zy / zLen, z2 = zz / zLen;

  const xx = up[1] * z2 - up[2] * z1, xy = up[2] * z0 - up[0] * z2, xz = up[0] * z1 - up[1] * z0;
  const xLen = Math.hypot(xx, xy, xz) || 1;
  const x0 = xx / xLen, x1 = xy / xLen, x2 = xz / xLen;

  const y0 = z1 * x2 - z2 * x1;
  const y1 = z2 * x0 - z0 * x2;
  const y2 = z0 * x1 - z1 * x0;

  return new Float32Array([
    x0, y0, z0, 0,
    x1, y1, z1, 0,
    x2, y2, z2, 0,
    -(x0 * eye[0] + x1 * eye[1] + x2 * eye[2]),
    -(y0 * eye[0] + y1 * eye[1] + y2 * eye[2]),
    -(z0 * eye[0] + z1 * eye[1] + z2 * eye[2]),
    1,
  ]);
}

function createCube() {
  const positions = [
    -1,-1, 1, 1,-1, 1, 1, 1, 1, -1, 1, 1,
    -1,-1,-1, -1, 1,-1, 1, 1,-1, 1,-1,-1,
    -1, 1,-1, -1, 1, 1, 1, 1, 1, 1, 1,-1,
    -1,-1,-1, 1,-1,-1, 1,-1, 1, -1,-1, 1,
     1,-1,-1, 1, 1,-1, 1, 1, 1, 1,-1, 1,
    -1,-1,-1, -1,-1, 1, -1, 1, 1, -1, 1,-1,
  ];
  const normals = [
    0,0,1, 0,0,1, 0,0,1, 0,0,1,
    0,0,-1, 0,0,-1, 0,0,-1, 0,0,-1,
    0,1,0, 0,1,0, 0,1,0, 0,1,0,
    0,-1,0, 0,-1,0, 0,-1,0, 0,-1,0,
    1,0,0, 1,0,0, 1,0,0, 1,0,0,
    -1,0,0, -1,0,0, -1,0,0, -1,0,0,
  ];
  const indices = [];
  for (let i = 0; i < 6; i++) {
    const offset = i * 4;
    indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint16Array(indices) };
}

const mesh = createCube();
const vao = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, vao);
const packed = new Float32Array((mesh.positions.length + mesh.normals.length));
for (let i = 0; i < mesh.positions.length / 3; i++) {
  packed.set(mesh.positions.slice(i * 3, i * 3 + 3), i * 6);
  packed.set(mesh.normals.slice(i * 3, i * 3 + 3), i * 6 + 3);
}
gl.bufferData(gl.ARRAY_BUFFER, packed, gl.STATIC_DRAW);

const ibo = gl.createBuffer();
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

gl.enableVertexAttribArray(loc.pos);
gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 24, 0);
gl.enableVertexAttribArray(loc.normal);
gl.vertexAttribPointer(loc.normal, 3, gl.FLOAT, false, 24, 12);

gl.enable(gl.DEPTH_TEST);
gl.uniform3f(loc.lightDir, 0.6, 1.0, 0.3);

const keys = new Set();
window.addEventListener("keydown", (e) => keys.add(e.key.toLowerCase()));
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

const state = {
  angle: 0,
  speed: 0,
  lap: 0,
  lastAngle: 0,
};

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  gl.viewport(0, 0, canvas.width, canvas.height);
}
window.addEventListener("resize", resize);
resize();

function drawCube(model, color) {
  gl.uniformMatrix4fv(loc.model, false, model);
  gl.uniform3fv(loc.color, color);
  gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
}

function update(dt) {
  const accel = keys.has("w") || keys.has("arrowup") ? 18 : 0;
  const brake = keys.has("s") || keys.has("arrowdown") ? 28 : 0;
  state.speed += (accel - brake) * dt;
  if (keys.has(" ")) state.speed -= 16 * dt;
  state.speed -= 4.5 * dt;
  state.speed = Math.max(0, Math.min(72, state.speed));

  const steer = (keys.has("a") || keys.has("arrowleft") ? 1 : 0) - (keys.has("d") || keys.has("arrowright") ? 1 : 0);
  const turnFactor = (0.35 + state.speed / 200) * steer;
  state.angle += turnFactor * dt;

  const prev = (state.lastAngle % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  const now = (state.angle % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  if (prev > 5.5 && now < 0.7 && state.speed > 12) state.lap += 1;
  state.lastAngle = state.angle;

  speedEl.textContent = Math.round(state.speed * 3.6);
  lapsEl.textContent = state.lap;
}

function render() {
  gl.clearColor(0.03, 0.05, 0.11, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  const aspect = canvas.width / canvas.height;
  const proj = mat4Perspective(Math.PI / 3, aspect, 0.1, 250);

  const radius = 45;
  const cx = Math.cos(state.angle) * radius;
  const cz = Math.sin(state.angle) * radius;
  const carDir = state.angle + Math.PI / 2;

  const cam = [cx - Math.cos(carDir) * 14, 7, cz - Math.sin(carDir) * 14];
  const view = mat4LookAt(cam, [cx, 1.5, cz], [0, 1, 0]);

  gl.uniformMatrix4fv(loc.view, false, view);
  gl.uniformMatrix4fv(loc.proj, false, proj);

  // 草地
  drawCube(mat4Multiply(mat4Translate(0, -1.2, 0), mat4Scale(120, 0.5, 120)), [0.11, 0.36, 0.14]);

  // 环形赛道块
  const segments = 72;
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    const rot = mat4RotateY(-a);
    const transform = mat4Multiply(mat4Multiply(mat4Translate(x, -0.6, z), rot), mat4Scale(7.5, 0.2, 3.2));
    drawCube(transform, i % 2 === 0 ? [0.18, 0.19, 0.22] : [0.2, 0.21, 0.24]);
  }

  // 车身
  const body = mat4Multiply(mat4Multiply(mat4Translate(cx, 0.2, cz), mat4RotateY(-carDir)), mat4Scale(2.2, 0.7, 1.2));
  drawCube(body, [0.86, 0.16, 0.08]);
  const cabin = mat4Multiply(mat4Multiply(mat4Translate(cx, 1.0, cz), mat4RotateY(-carDir)), mat4Scale(1.2, 0.55, 0.9));
  drawCube(cabin, [0.35, 0.7, 0.95]);
}

let prev = performance.now();
function tick(now) {
  const dt = Math.min((now - prev) / 1000, 0.05);
  prev = now;
  update(dt);
  render();
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
