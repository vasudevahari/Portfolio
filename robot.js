// A small orthographic WebGL renderer. All parts share the same two parametric
// primitives and studio shader. No downloaded model or animation clips.
(() => {
  'use strict';
  const canvas = document.querySelector('#robot');
  const stage = document.querySelector('.companion');
  if (!canvas || !stage) return;
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return; // The static render underneath is also the no-WebGL version.

  const vertex = `
    attribute vec3 position, normal;
    uniform mat4 model;
    varying vec3 world, norm, local;
    void main(){
      world = (model * vec4(position,1.)).xyz;
      norm = mat3(model) * normal;
      local = position;
      gl_Position = vec4(world.xy / 3.22, -world.z / 6., 1.);
    }`;
  const fragment = `
    precision highp float;
    varying vec3 world, norm, local;
    uniform vec3 tint;
    uniform float surface, shade, blink;
    uniform vec2 gaze;

    // Reflections of long strip lights and softboxes on a curved surface.
    float spot(vec3 r, vec3 l, float power) {
      return pow(max(0., dot(r, normalize(l))),power);
    }
    float stroke(vec2 p, vec2 a, vec2 b) {
      vec2 ab = b-a;
      return length(p-a-ab*clamp(dot(p-a,ab)/dot(ab,ab),0.,1.));
    }
    void main(){
      vec3 n = normalize(norm);
      vec3 r = reflect(vec3(0.,0.,-1.), n);
      float f = pow(1. - abs(n.z), 2.3);
      float key = max(0.,dot(n, normalize(vec3(-.56,.80,.62))));
      float rim = max(0.,dot(n,normalize(vec3(.83,.48,-.48))));
      float bounce = max(0.,dot(n,normalize(vec3(-.52,-.83,-.24))));
      vec3 violet = vec3(.47,.22,1.);
      vec3 blue = vec3(.33,.45,1.);
      float box = spot(r,vec3(-.61,.90,.34),15.);
      float spec = spot(r,vec3(-.71,.85,.43),88.);
      float stripe = smoothstep(.90,.955,dot(normalize(r.yz),vec2(.96,-.28))) *
                     (1.-smoothstep(.72,.96,abs(r.x)));
      vec3 edge = vec3(.76,.57,1.)*pow(rim,5.) + blue*pow(bounce,4.);
      vec3 col = tint * (vec3(.235,.204,.39)+vec3(.56,.591,.683)*key
              + vec3(.172,.13,.20)*max(0.,n.z)) * shade;
      col += edge*.77 + violet*pow(max(0.,n.x),3.)*.38;
      col += (vec3(.61,.56,1.)+.4*blue)*f*.58;
      col += (.095*box + .235*spec + stripe*.14)*shade;
      if(surface == 0.) {
        col *= 1.-.36*smoothstep(.12,.69,local.y)*(1.-smoothstep(.73,1.,world.y))*(1.-smoothstep(.7,1.,abs(world.x)));
        col += vec3(.298,.293,.66)*pow(max(0.,dot(n,normalize(vec3(-.85,.48,-.32)))),6.);
      } else if(surface == 1.) { // polished midnight enamel
        col = tint*(.5+.8*key) + edge*.66 + f*vec3(.31,.21,.62);
        col += (.28*box+.48*spec+.16*stripe)*vec3(.88,.82,1.);
      } else if(surface == 2.) { // anodized metal
        col = tint * (.5+.38*key+.12*r.y+.09*sin(r.y*11.+r.x*3.))*shade
            + .78*edge + vec3(.57,.34,1.)*f + .44*box+.72*spec+.4*stripe;
      } else if(surface == 3.) { // visor and emissive pixel eyes
        float high = smoothstep(.08,.56,r.y+.32*r.x);
        col = vec3(.025,.021,.075)+vec3(.064,.055,.14)*high;
        col += .33*edge + vec3(.32,.24,.6)*f;
        col += vec3(.43,.41,.59)*box*.64 + .095*spec;
        col += vec3(.219,.176,.34)*smoothstep(.713,.751,r.y+.32*r.x)*high;
        col += vec3(.72,.76,1.)*stripe*.34;
        vec2 uv = local.xy - gaze;
        vec2 p = vec2(abs(uv.x)-.495, uv.y);
        float d = length(vec2(p.x, max(0.,abs(p.y)/(.16+.84*blink)-.163))) - .119;
        float mask = 1.-smoothstep(-.008,.009,d);
        col += violet*.52*exp(-max(0.,d)*7.) + blue*.26*exp(-max(0.,d)*18.);
        col = mix(col, mix(vec3(.57,.41,1.), vec3(.95,.97,1.),clamp(uv.y*1.6+.65,0.,1.)),mask);
        col += vec3(.08,.045,.22)*smoothstep(.57,.78,-local.y);
      } else if(surface == 4.) { // illuminated fittings
        col = tint*.78 + vec3(.46,.51,.39)*key + .34*box+f*violet;
      } else if(surface == 5.) { // chest display
        vec2 p = vec2(abs(local.x),abs(local.y));
        float d = min(stroke(p,vec2(.32,0.),vec2(.176,.127)),
                      stroke(local.xy,vec2(-.057,-.174),vec2(.057,.174)));
        col = tint + .26*edge + .28*box + vec3(.22,.17,.47)*f;
        col += violet*.42*exp(-d*12.);
        col = mix(col,vec3(.85,.79,1.),1.-smoothstep(.024,.038,d));
      }
      gl_FragColor = vec4(col,1.);
    }`;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const uniforms = {};
  for (const name of ['model', 'tint', 'surface', 'shade', 'blink', 'gaze']) {
    uniforms[name] = gl.getUniformLocation(program, name);
  }

  const { PI, sin, cos, abs, sign } = Math;
  // Rigid transforms, in column-major order. The camera faces down -Z.
  function product(a, b) {
    const out = new Float32Array(16);
    for (let i = 0; i < 16; i++) {
      const row = i % 4,
        col = i - row;
      out[i] =
        a[row] * b[col] + a[row + 4] * b[col + 1] + a[row + 8] * b[col + 2] + a[row + 12] * b[col + 3];
    }
    return out;
  }
  function pose(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const a = cos(rx),
      b = sin(rx),
      c = cos(ry),
      d = sin(ry),
      e = cos(rz),
      f = sin(rz);
    return [
      c * e,
      c * f,
      -d,
      0,
      b * d * e - a * f,
      b * d * f + a * e,
      b * c,
      0,
      a * d * e + b * f,
      a * d * f - b * e,
      a * c,
      0,
      x,
      y,
      z,
      1,
    ];
  }

  const vertices = [],
    indices = [],
    meshes = new Map();
  const pow = (v, k) => sign(v) * abs(v) ** k;
  // A superellipsoid is a sphere with adjustable squareness. The front cap
  // uses a separate exponent for the outline and the curvature of the glass.
  function mesh([x, y, z], round, cap) {
    const key = [x, y, z, round, cap].join('/');
    if (meshes.has(key)) return meshes.get(key);
    const start = indices.length,
      base = vertices.length / 6;
    const rows = x > 0.7 ? 40 : 20,
      cols = x > 0.7 ? 80 : 36;
    const curve = cap || round;
    for (let i = 0; i <= rows; i++) {
      const a = PI * ((i / rows) * (cap ? 0.5 : 1) - (cap ? 0 : 0.5));
      for (let j = 0; j <= cols; j++) {
        const b = (j * 2 * PI) / cols;
        const point = (p, q) => [
          pow(cos(a), q) * pow(cos(b), p),
          pow(cos(a), q) * pow(sin(b), p),
          pow(sin(a), q),
        ];
        const [u, v, w] = point(round, curve);
        const [nx, ny, nz] = point(2 - round, 2 - curve);
        const length = Math.hypot(nx / x, ny / y, nz / z);
        vertices.push(x * u, y * v, z * w, nx / x / length, ny / y / length, nz / z / length);
        if (i && j) {
          const k = base + i * (cols + 1) + j;
          indices.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1);
        }
      }
    }
    const geometry = { offset: start * 2, count: indices.length - start };
    meshes.set(key, geometry);
    return geometry;
  }

  function group(parent, ...p) {
    const node = { parent, pose: pose(...p) };
    nodes.push(node);
    return node;
  }
  const nodes = [],
    root = group(null);
  function part(parent, at, size, color, round = 1, surface = 0, shade = 1, cap = 0) {
    const node = group(parent, ...at);
    Object.assign(node, mesh(size, round, cap), { color, surface, shade });
    return node;
  }
  const white = [1, 0.99, 1],
    alloy = [0.77, 0.77, 0.9],
    ink = [0.063, 0.045, 0.129],
    purple = [0.51, 0.22, 1],
    light = [0.67, 0.43, 1],
    graphite = [0.2, 0.192, 0.31];
  const body = group(root, 0, -0.92, 0);
  const head = group(root, 0, 0.84, 0);
  const hand = group(root);
  const boots = [];

  // Swept ceramic helmet, layered gasket, visor, aerial and headphone cups.
  part(head, [0, 0, 0], [1.47, 1.12, 1.12], white, 0.78);
  part(head, [0, -0.037, 0.53], [1.396, 0.979, 0.707], alloy, 0.77, 2, 1, 0.91);
  part(head, [0, -0.035, 0.58], [1.354, 0.938, 0.682], ink, 0.77, 1, 1, 0.92);
  part(head, [0, -0.035, 0.632], [1.305, 0.89, 0.705], ink, 0.77, 3, 1, 0.92);
  const aerial = group(head, -0.26, 1, 0, 0, 0, 0.052);
  part(aerial, [0, 0.1, 0], [0.18, 0.102, 0.18], graphite, 0.62, 2);
  part(aerial, [0, 0.35, 0], [0.046, 0.28, 0.046], alloy, 0.57, 2);
  part(aerial, [0, 0.626, 0], [0.162, 0.162, 0.162], purple, 1, 2);
  part(aerial, [0, 0.66, 0.02], [0.149, 0.159, 0.15], light, 1, 4);
  for (const side of [-1, 1]) {
    const ear = group(head, side * 1.4, -0.045, -0.01, 0, (side * PI) / 2);
    part(ear, [0, 0, 0], [0.59, 0.6, 0.173], ink, 0.93, 1);
    part(ear, [0, 0, 0.106], [0.53, 0.55, 0.174], purple, 0.93, 2);
    part(ear, [0, 0, 0.19], [0.49, 0.5, 0.15], white, 0.93);
    part(ear, [0, 0, 0.276], [0.384, 0.393, 0.095], alloy, 1, 2);
    part(ear, [0, 0, 0.32], [0.325, 0.337, 0.086], purple, 0.96, 2);
    part(ear, [0, 0, 0.39], [0.212, 0.22, 0.035], light, 1, 4);
    part(ear, [0, 0, 0.407], [0.175, 0.183, 0.04], purple, 1, 2);
  }

  // Collar, torso, screen and articulated shoulder joints.
  part(body, [0, 0.71, 0], [0.49, 0.26, 0.45], ink, 0.51, 1);
  part(body, [0, 0.56, 0], [0.64, 0.12, 0.55], purple, 0.71, 2);
  part(body, [0, -0.47, 0], [0.664, 0.235, 0.542], ink, 0.7, 1);
  part(body, [0, -0.418, 0], [0.719, 0.209, 0.582], purple, 0.75, 2);
  part(body, [0, 0.021, 0], [0.822, 0.678, 0.677], white, 0.77, 0, 0.94);
  part(body, [0, 0.046, 0.549], [0.504, 0.36, 0.168], alloy, 0.67, 2);
  part(body, [0, 0.046, 0.58], [0.454, 0.313, 0.17], ink, 0.64, 5);
  for (let i = -1; i <= 1; i++)
    part(
      body,
      [i * 0.088, -0.355, 0.609],
      [0.025, 0.025, 0.026],
      i === 0 ? light : purple,
      1,
      i === 0 ? 4 : 2
    );
  for (const s of [-1, 1]) {
    part(body, [0.787 * s, 0.19, 0], [0.277, 0.284, 0.27], graphite, 1, 2);
    const boot = group(body);
    boots.push(boot);
    part(boot, [0, 0.178, 0], [0.265, 0.327, 0.265], ink, 0.72, 1);
    part(boot, [0, -0.16, 0.038], [0.355, 0.463, 0.407], white, 0.78);
    part(boot, [0, -0.406, 0.064], [0.337, 0.203, 0.378], purple, 0.73, 2);
    part(boot, [0, -0.506, 0.078], [0.295, 0.126, 0.312], ink, 0.76, 1);
    part(boot, [0, -0.585, 0.079], [0.219, 0.07, 0.265], light, 0.82, 4);
  }
  const arm = group(body, -1.07, -0.092, 0.025, 0.14, -0.17, -0.58);
  part(arm, [0, 0, 0], [0.28, 0.48, 0.321], white, 0.83);
  part(arm, [0, -0.268, 0], [0.257, 0.148, 0.29], purple, 0.64, 2);
  part(arm, [0, -0.41, 0], [0.194, 0.194, 0.215], ink, 1, 1);
  part(arm, [0, -0.604, 0], [0.26, 0.27, 0.259], white, 0.81);
  part(arm, [0.203, -0.546, 0.091], [0.119, 0.175, 0.135], alloy, 0.9);
  const elbow = group(body, 1.231, 0.22, 0.11, 0, 0.11, -1.22);
  part(elbow, [0, 0, 0], [0.26, 0.528, 0.298], white, 0.82);
  part(elbow, [0, 0.39, 0], [0.237, 0.133, 0.273], purple, 0.65, 2);
  part(elbow, [0, 0.539, 0], [0.21, 0.21, 0.21], ink, 1, 1);
  // The open hand pivots at its wrist, with three padded fingers and a thumb.
  part(hand, [0, 0.129, 0], [0.252, 0.147, 0.242], purple, 0.61, 2);
  part(hand, [0, 0.345, 0.012], [0.34, 0.32, 0.201], white, 0.77);
  part(hand, [0, 0.36, 0.19], [0.151, 0.152, 0.035], alloy, 1, 2);
  part(hand, [0, 0.36, 0.211], [0.104, 0.103, 0.028], purple, 1, 2);
  part(hand, [-0.348, 0.429, 0.078, 0, 0, 0.54], [0.108, 0.226, 0.121], white, 0.85, 0, 1);
  for (let i = -1; i <= 1; i++) {
    const finger = group(hand, i * 0.219, 0.538, 0, -0.09, 0, -i * 0.227);
    part(finger, [0, 0.072, 0], [0.092, 0.121, 0.097], graphite, 0.76, 1);
    part(finger, [0, 0.257, 0], [0.109, i ? 0.211 : 0.26, 0.122], white, 0.74);
  }

  function buffer(target, data) {
    gl.bindBuffer(target, gl.createBuffer());
    gl.bufferData(target, data, gl.STATIC_DRAW);
  }
  buffer(gl.ARRAY_BUFFER, new Float32Array(vertices));
  buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices));
  for (const [name, offset] of [
    ['position', 0],
    ['normal', 12],
  ]) {
    const loc = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 24, offset);
  }
  const mouse = { x: 0, y: 0 },
    look = { x: 0, y: 0 };
  let time = 0,
    last = 0,
    frameId = 0,
    waveStart = -10,
    visible = false;
  const moving = () => !document.documentElement.classList.contains('still');
  function render(now) {
    frameId = 0;
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    const ease = 1 - Math.exp(-6 * dt);
    last = now;
    time += dt;
    look.x += (mouse.x - look.x) * ease;
    look.y += (mouse.y - look.y) * ease;
    const waveTime = time - waveStart;
    const hello = waveTime < 2 ? sin(waveTime * PI * 0.5) ** 2 : 0;
    const sway = sin(time * 1.59);
    root.pose = pose(
      -0.12,
      0.01 + sway * 0.102 + 0.127 * hello,
      0,
      -0.028,
      -0.22,
      0.242 + 0.042 * sin(time * 1.13)
    );
    head.pose = pose(
      0,
      0.85 + 0.025 * sway,
      0,
      -0.047 - 0.14 * look.y,
      0.2 * look.x - 0.077 + 0.042 * sin(time * 0.78),
      -0.051 - 0.108 * hello + 0.032 * sway
    );
    hand.pose = pose(
      1.735,
      -0.519,
      0.224,
      -0.075,
      0.09,
      -0.54 + 0.094 * sin(time * 2.6) + 0.308 * hello * sin(waveTime * 13)
    );
    arm.pose = pose(-1.07, -0.092, 0.025, 0.14, -0.17, -0.58 + 0.112 * sway);
    boots.forEach((boot, i) => {
      const side = i * 2 - 1;
      boot.pose = pose(
        side * 0.431,
        -0.86,
        -0.019,
        -0.236 + 0.207 * side + 0.12 * sin(time * 1.59 + i),
        0,
        side * 0.219 + 0.068 * sway
      );
    });
    gl.uniform1f(uniforms.blink, 1 - Math.exp(-(((time % 4.83) - 3.66) ** 2) / 0.0045));
    gl.uniform2f(uniforms.gaze, look.x * 0.123, look.y * 0.113);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const node of nodes) {
      node.transform = node.parent ? product(node.parent.transform, node.pose) : node.pose;
      if (!node.count) continue;
      gl.uniformMatrix4fv(uniforms.model, false, node.transform);
      gl.uniform3fv(uniforms.tint, node.color);
      gl.uniform1f(uniforms.surface, node.surface);
      gl.uniform1f(uniforms.shade, node.shade);
      gl.drawElements(gl.TRIANGLES, node.count, gl.UNSIGNED_SHORT, node.offset);
    }
    if (moving() && visible && !document.hidden) frameId = requestAnimationFrame(render);
  }
  let contextLost = false;
  function refresh() {
    cancelAnimationFrame(frameId);
    stage.disabled = !moving() || contextLost;
    last = 0;
    if (!visible || document.hidden || contextLost) return;
    const size = Math.min(1440, Math.round(canvas.clientWidth * Math.max(1.35, devicePixelRatio)));
    if (canvas.width !== size) {
      canvas.width = canvas.height = size;
      gl.viewport(0, 0, size, size);
    }
    render(performance.now());
    stage.classList.add('ready');
  }
  new ResizeObserver(refresh).observe(stage);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  }).observe(stage);
  document.addEventListener('visibilitychange', refresh);
  document.addEventListener('motionchange', refresh);
  window.addEventListener(
    'pointermove',
    (e) => {
      if (!visible || e.pointerType === 'touch' || !moving()) return;
      mouse.x = (e.clientX / innerWidth) * 2 - 1;
      mouse.y = 1 - (e.clientY / innerHeight) * 2;
    },
    { passive: true }
  );
  document.addEventListener('pointerleave', () => {
    mouse.x = mouse.y = 0;
  });
  stage.addEventListener('click', () => {
    if (moving()) waveStart = time;
  });
  canvas.addEventListener('webglcontextlost', () => {
    contextLost = true;
    stage.disabled = true;
    cancelAnimationFrame(frameId);
    stage.classList.remove('ready');
  });
})();
