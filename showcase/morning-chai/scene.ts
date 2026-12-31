// The picture is worked out by following rays of light (a path tracer) in a fragment shader. Each sample picks its own moment within the shutter, its own
// point on the lens, its own point on the window, so motion blur, focus, soft shadows, bounced light and smooth edges all come from the same average.
// Units are centimetres. The cup stands at the origin; the window is on the left.
export const trace = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes; uniform float uTime, uShutter; uniform int uSeed, uSpp; out vec4 outColor;
const float PI = 3.14159265, H = 9.4, RB = 2.75, RT = 3.75, WALL = .16, TEA = 8.0, INF = 1e9;
const vec3 WC = vec3(-34., 23., -9.), WX = vec3(4., 0., 13.), WY = vec3(0., 13., 0.);   // the window: centre and half sides
uint rs; float rnd() { rs = rs * 747796405u + 2891336453u; uint w = ((rs >> ((rs >> 28u) + 4u)) ^ rs) * 277803737u; return float((w >> 22u) ^ w) / 4294967296.; }
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s; }

// ---- what a ray meets ----
struct Hit { float t; vec3 n; int m; vec3 o; };   // m: 1 stone, 2 steel, 3 tea, 4 water, 5 window, 6 cardamom
const vec3 CUP2 = vec3(-7.6, 0., -13.5);
const int DROPS = 9;
vec4 drop(int i) { float k = float(i); return vec4(2.2 + 7.2 * h2(vec2(k, 3.7)) - (i > 5 ? 11. : 0.), 6.5 * h2(vec2(k, 9.1)) + 1.6, .22 + .42 * h2(vec2(k, 1.3)), 0.); }
float fallY(float t) { float f = t - 1.15; return f < 0. ? INF : 30. - 490. * f * f; }   // one drop falls into the cup
const float SPLASH = 1.362;
void cone(vec3 ro, vec3 rd, float r0, float r1, float y0, float y1, float side, vec3 at, inout Hit h) {
  float k = (r1 - r0) / (y1 - y0), r = r0 + k * (ro.y - y0), a = rd.x * rd.x + rd.z * rd.z - k * k * rd.y * rd.y, b = ro.x * rd.x + ro.z * rd.z - k * r * rd.y, c = ro.x * ro.x + ro.z * ro.z - r * r, d = b * b - a * c;
  if (d < 0.) return; d = sqrt(d);
  for (int i = 0; i < 2; i++) { float t = (-b + (i == 0 ? -d : d)) / a; if (t < 1e-3 || t > h.t) continue; float y = ro.y + t * rd.y; if (y < y0 || y > y1) continue;
    vec3 p = ro + t * rd; h = Hit(t, normalize(vec3(p.x, -k * length(p.xz), p.z)) * side, 2, at); return; }
}
void cup(vec3 ro, vec3 rd, vec3 at, inout Hit h) {
  vec3 o = ro - at; float b = dot(o.xz, rd.xz), a = dot(rd.xz, rd.xz), c = dot(o.xz, o.xz) - 17.; if (b * b - a * c < 0.) return;
  cone(o, rd, RB, RT, .12, H, 1., at, h); cone(o, rd, RB - WALL, RT - WALL, .4, H, -1., at, h);
  // the rolled rim: a flat ring whose normal is bent as if it were round
  float t = (H - o.y) / rd.y; if (t > 1e-3 && t < h.t) { vec3 p = o + t * rd; float r = length(p.xz), e = (r - RT + WALL * .5) / .26; if (abs(e) < 1.) h = Hit(t, normalize(vec3(p.x / r * e, sqrt(1.02 - e * e), p.z / r * e)), 2, at); }
  t = (TEA - o.y) / rd.y; if (t > 1e-3 && t < h.t) { vec3 p = o + t * rd; if (dot(p.xz, p.xz) < 12.0) h = Hit(t, vec3(0, 1, 0), 3, at); }
}
void ball(vec3 ro, vec3 rd, vec3 c, vec3 s, int m, float ymin, inout Hit h) {
  vec3 o = (ro - c) / s, d = rd / s; float a = dot(d, d), b = dot(o, d), q = b * b - a * (dot(o, o) - 1.); if (q < 0.) return; q = sqrt(q); float t = (-b - q) / a; if (t < 1e-3) t = (-b + q) / a;
  if (t < 1e-3 || t > h.t || ro.y + t * rd.y < ymin) return; h = Hit(t, normalize((o + t * d) / s), m, c);
}
Hit scene(vec3 ro, vec3 rd, float time, bool water) {
  Hit h = Hit(INF, vec3(0), 0, vec3(0));
  float t = -ro.y / rd.y; if (t > 1e-3) h = Hit(t, vec3(0, 1, 0), 1, vec3(0));
  cup(ro, rd, vec3(0), h); cup(ro, rd, CUP2, h);
  ball(ro, rd, vec3(5.9, .42, 4.1), vec3(.98, .42, .45), 6, 0., h); ball(ro, rd, vec3(7.3, .4, 2.5), vec3(.46, .4, .92), 6, 0., h); ball(ro, rd, vec3(4.9, .38, 5.7), vec3(.8, .38, .4), 6, 0., h);
  if (water) { vec3 e = ro - vec3(3., 0., 4.); if (true) for (int i = 0; i < DROPS; i++) { vec4 d = drop(i); ball(ro, rd, vec3(d.x, -.04, d.y), vec3(d.z, d.z * .5, d.z * (.8 + .4 * h2(vec2(float(i), 5.)))), 4, 0., h); } }
  float fy = fallY(time); if (fy > TEA && fy < 40.) ball(ro, rd, vec3(.5, fy, .3), vec3(.2, .26, .2), 4, -9., h);
  vec3 wn = normalize(cross(WX, WY)); float dn = dot(rd, wn); t = dot(WC - ro, wn) / dn;
  if (t > 1e-3 && t < h.t) { vec3 q = ro + t * rd - WC; float u = dot(q, WX) / dot(WX, WX), v = dot(q, WY) / dot(WY, WY); if (abs(u) < 1. && abs(v) < 1.) h = Hit(t, wn, 5, vec3(u, v, 0)); }
  return h;
}
bool blocked(vec3 ro, vec3 rd, float far) { Hit h = Hit(far, vec3(0), 0, vec3(0)); cup(ro, rd, vec3(0), h); if (h.m == 0) cup(ro, rd, CUP2, h); if (h.m == 0) { ball(ro, rd, vec3(5.9, .42, 4.1), vec3(.98, .42, .45), 6, 0., h); ball(ro, rd, vec3(7.3, .4, 2.5), vec3(.46, .4, .92), 6, 0., h); ball(ro, rd, vec3(4.9, .38, 5.7), vec3(.8, .38, .4), 6, 0., h); } return h.m != 0; }

// ---- light ----
vec3 pane(vec2 q) {   // the morning outside: low sun behind leaves, with the bars of the window across it
  float bars = smoothstep(.03, .055, abs(q.x)) * smoothstep(.025, .045, abs(q.y - .28)) * smoothstep(1., .96, max(abs(q.x), abs(q.y)));
  float leaves = smoothstep(.42, .62, fbm(q * vec2(3.1, 4.) + 3.)); vec3 sky = mix(vec3(1., .74, .46), vec3(.75, .86, 1.), clamp(q.y * .5 + .5, 0., 1.));
  return bars * sky * mix(6., 24., leaves);
}
vec3 room(vec3 d) {   // everything far away: a dim warm kitchen
  vec3 c = mix(vec3(.10, .062, .042), vec3(.20, .15, .115), smoothstep(-.2, .8, d.y)); vec2 q = vec2(d.x / max(.05, -d.z), d.y / max(.05, -d.z));
  if (d.z < 0.) { c += vec3(.34, .19, .09) * exp(-dot(q - vec2(-.55, .1), q - vec2(-.55, .1)) * 3.5); float shelf = smoothstep(.02, .0, abs(q.y - .17)) * step(-.1, q.x); c = mix(c, vec3(.05, .028, .018), shelf * .8);
    for (int i = 0; i < 5; i++) { float k = float(i); vec2 p = vec2(.02 + k * .13, .235 + .02 * h2(vec2(k, 2.))); vec2 e = abs(q - p) / vec2(.042, .058); c = mix(c, i == 1 ? vec3(.55, .12, .05) : i == 3 ? vec3(.62, .38, .06) : vec3(.16, .2, .13), smoothstep(1.05, .9, max(e.x, e.y)) * .85); } }
  else { float side = d.x / max(.15, d.z); c += vec3(.46, .42, .37) * smoothstep(-.3, .5, d.y + .25) * (smoothstep(.15, .5, side) * smoothstep(1.9, 1.1, side) + .35 * smoothstep(-.2, -.7, side)); }
  return c;
}
vec3 direct(vec3 p, vec3 n) {
  float u = rnd() * 2. - 1., v = rnd() * 2. - 1.; vec3 l = WC + u * WX + v * WY - p; float d2 = dot(l, l), d = sqrt(d2); l /= d; vec3 wn = normalize(cross(WX, WY)); float c = dot(n, l), cw = abs(dot(wn, l)); if (c <= 0.) return vec3(0);
  if (blocked(p + n * 2e-3, l, d - .01)) return vec3(0); return pane(vec2(u, v)) * c * cw * 4. * length(WX) * length(WY) / (d2 * PI);
}
// The sun, low behind the window: a narrow beam, so the bars, the leaves and the cups throw shadows with edges that soften with distance.
vec3 sun(vec3 p, vec3 n) {
  vec3 l = normalize(vec3(-.76, .50, -.36) + .011 * vec3(rnd() - .5, rnd() - .5, rnd() - .5) * 2.); float c = dot(n, l); if (c <= 0.) return vec3(0);
  vec3 wn = normalize(cross(WX, WY)); float t = dot(WC - p, wn) / dot(l, wn); if (t < 0.) return vec3(0); vec3 q = p + t * l - WC; vec2 w = vec2(dot(q, WX) / dot(WX, WX), dot(q, WY) / dot(WY, WY)); if (abs(w.x) > 1. || abs(w.y) > 1.) return vec3(0);
  float open = smoothstep(.03, .05, abs(w.x)) * smoothstep(.03, .05, abs(w.y - .28)) * mix(.25, 1., smoothstep(.36, .5, fbm(w * 3.4 + 8.))); if (open < .01 || blocked(p + n * 2e-3, l, t)) return vec3(0);
  return vec3(5.2, 3.35, 1.75) * c * open;
}
vec3 hemi(vec3 n) { float a = rnd() * 2. * PI, z = rnd() * 2. - 1.; vec3 s = vec3(sqrt(1. - z * z) * vec2(cos(a), sin(a)), z); return normalize(n + s * .999); }
vec2 gauss() { float r = sqrt(-2. * log(max(1e-6, rnd()))), a = 2. * PI * rnd(); return r * vec2(cos(a), sin(a)); }
float fres(float c, float f0) { return f0 + (1. - f0) * pow(clamp(1. - c, 0., 1.), 5.); }

// ---- surfaces: fine detail from noise, in colour, slope and roughness ----
void stone(vec3 p, out vec3 alb, out vec3 n, out float rough, out float coat) {
  float g = fbm(p.xz * 7.) * 1.15, g2 = fbm(p.xz * 15. + 5.) * 1.1, big = fbm(p.xz * .35 + 2.); alb = mix(vec3(.085, .075, .07), vec3(.27, .245, .22), smoothstep(.35, .85, g) * .6 + .45 * big); alb = mix(alb, vec3(.05, .045, .045), smoothstep(.62, .74, g2) * .7); alb = mix(alb, vec3(.62, .56, .5), smoothstep(.64, .74, fbm(p.xz * 12. + 40.)) * .5);
  float wet = smoothstep(.47, .56, fbm(p.xz * .23 + vec2(4.1, 1.7)) + .1 * exp(-dot(p.xz, p.xz) * .012));
  vec2 e = vec2(.04, 0.); float b0 = fbm(p.xz * 5.); vec2 sl = vec2(fbm((p.xz + e.xy) * 5.) - b0, fbm((p.xz + e.yx) * 5.) - b0) / e.x; n = normalize(vec3(-sl.x * .035 * (1. - wet) - sl.x * .0015, 1., -sl.y * .035 * (1. - wet) - sl.y * .0015));
  alb *= mix(1., .55, wet); rough = mix(.2 + .16 * g, .006, wet); coat = mix(.035, .05, wet);
}
vec3 path(vec3 ro, vec3 rd, float time, out float first) {
  vec3 sum = vec3(0), thr = vec3(1); bool spec = true; first = INF;
  for (int i = 0; i < 6; i++) {
    Hit h = scene(ro, rd, time, true); if (i == 0) first = h.t;
    if (h.m == 0) { sum += thr * room(rd); break; }
    if (h.m == 5) { if (spec) sum += thr * min(pane(h.o.xy), vec3(i == 0 ? 30. : 16.)); break; }
    vec3 p = ro + h.t * rd, n = h.n; if (h.m != 4 && dot(n, rd) > 0.) n = -n;
    if (h.m == 2) {   // spun steel: fine rings round the cup stretch the reflections up and down; finger marks dull it in places
      vec3 q = p - h.o; float a = atan(q.z, q.x), marks = smoothstep(.52, .75, fbm(vec2(a * 4., q.y * 1.1) + h.o.xz)); vec3 tang = normalize(vec3(-q.z, 0., q.x)), up = cross(tang, n); vec2 g = gauss();
      float band = .10 * sin(q.y * 9.) * smoothstep(.25, .0, abs(q.y - 7.5)) + .10 * sin(q.y * 9.) * smoothstep(.25, .0, abs(q.y - 2.));
      n = normalize(n + up * (g.x * mix(.028, .075, marks) + band + .012 * (noise(vec2(q.y * 60., a * 2.)) - .5)) + tang * (g.y * mix(.008, .05, marks) + .012 * (noise(vec2(a * 9., q.y)) - .5)));
      rd = reflect(rd, n); if (dot(rd, h.n) * dot(h.n, -rd) == 0.) break; thr *= mix(vec3(.74, .715, .68), vec3(1), pow(clamp(1. - abs(dot(rd, n)), 0., 1.), 5.)) * mix(1., .9, marks); ro = p + rd * 2e-3; spec = true;
    } else if (h.m == 4) {   // water
      bool inside = dot(rd, n) > 0.; vec3 m = inside ? -n : n; float eta = inside ? 1.33 : 1. / 1.33, c = -dot(rd, m); vec3 r = refract(rd, m, eta); if (r == vec3(0) || rnd() < fres(c, .02)) rd = reflect(rd, m); else rd = r; ro = p + rd * 2e-3; spec = true;
    } else {
      vec3 alb; float rough, coat; 
      if (h.m == 1) stone(p, alb, n, rough, coat);
      else if (h.m == 3) {   // milky tea: light goes in and comes back brown; froth gathers at the edge; the fallen drop leaves rings
        vec3 q = p - h.o; float r = length(q.xz), fr = smoothstep(.45, .7, fbm(q.xz * 2.3 + 1.) * .55 + smoothstep(2.1, 3.5, r) * .62), cell = noise(q.xz * 11.); alb = mix(vec3(.50, .215, .075), vec3(.80, .56, .34), fr * (.55 + .45 * cell)); rough = mix(.015, .3, fr); coat = .03; vec2 sl = vec2(noise(q.xz * 11. + .5) - .5, noise(q.xz * 11. + 9.) - .5) * fr * .5;
        float f = time - SPLASH; if (f > 0. && h.o.x == 0.) { vec2 c = q.xz - vec2(.5, .3); float d = length(c), w = d - f * 5.5; sl += c / max(d, .05) * cos(w * 7.) * .34 * exp(-w * w * 1.4) * exp(-f * 1.7); } n = normalize(vec3(sl.x, 1., sl.y));
      } else { alb = vec3(.30, .36, .13) * (.65 + .5 * noise(p.xz * 6. + p.y * 9.)); rough = .3; coat = .035; vec3 q = p - h.o; n = normalize(n + .16 * sin(atan(q.y, h.o.x == 7.3 ? q.x : q.z) * 9.) * vec3(0, 1, 0)); }
      if (rnd() < fres(abs(dot(rd, n)), coat)) { vec2 g = gauss() * rough; vec3 m = normalize(n + vec3(g.x, 0., g.y)); rd = reflect(rd, m); if (rd.y < 0. && h.m != 6) rd.y = -rd.y; ro = p + h.n * 2e-3; spec = true; }
      else { thr *= alb; sum += thr * (direct(p, n) + sun(p, n)); rd = hemi(n); ro = p + h.n * 2e-3; spec = false; }
    }
    if (i > 2) { float k = max(thr.x, max(thr.y, thr.z)); if (rnd() > k) break; thr /= k; }
  }
  return sum;
}
// Steam: thin, lit from the window side, on a sheet through the cup's middle that faces the camera, so the lens blurs it as it should.
float steam(vec3 p, float time) { float y = p.y - TEA; if (y < 0. || y > 17.) return 0.; float x = p.x - .55 * sin(y * .33 - time * 1.1) * min(1., y * .15) * 1.8, w = 1.5 + y * .13; vec2 q = vec2(x * .42, y * .17 - time * .75); float warp = fbm(q * 1.4 + vec2(0., -time * .2)); float s = fbm(q * vec2(1.7, 1.) + warp * 1.9); return smoothstep(.46, .86, s) * exp(-x * x / (w * w)) * smoothstep(0., 1.6, y) * smoothstep(17., 5., y); }
void main() {
  vec3 acc = vec3(0);
  for (int s = 0; s < uSpp; s++) {
    rs = uint(gl_FragCoord.x) * 1973u + uint(gl_FragCoord.y) * 9277u + uint(uSeed + s) * 26699u; rnd(); rs ^= rs >> 13u; rnd();
    float time = uTime + rnd() * uShutter, go = uTime / 4.; vec2 px = (gl_FragCoord.xy + vec2(rnd(), rnd()) - .5 * uRes) / uRes.y;
    vec3 eye = vec3(mix(9.4, 7.2, go), mix(27.5, 25.5, go), mix(38., 34.5, go)) + .07 * vec3(sin(uTime * 1.9) + .5 * sin(uTime * 4.3), sin(uTime * 2.3 + 1.), 0.), look = vec3(.7, 5.6, 0.);
    vec3 f = normalize(look - eye), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f); vec3 d = normalize(f * 1.62 + px.x * r + px.y * u);
    float focus = dot(vec3(0., H, 3.4) - eye, f) / dot(d, f); vec3 fp = eye + d * focus; float a = rnd() * 2. * PI, q = sqrt(rnd()) * .46; vec3 ro = eye + (r * cos(a) + u * sin(a)) * q, rd = normalize(fp - ro);
    float first; vec3 c = path(ro, rd, time, first);
    float ts = dot(vec3(0, 0, 0) - ro, vec3(f.x, 0., f.z)) / dot(rd, vec3(f.x, 0., f.z)); vec3 sp = ro + ts * rd; if (ts > 0. && (ts < first + 4.)) { float m = steam(sp, time); c = c * (1. - .35 * m) + m * vec3(.62, .52, .42) * .62; }
    if (!any(isnan(c)) && !any(isinf(c))) acc += clamp(c, 0., 14.);
  }
  outColor = vec4(acc, float(uSpp));
}`;

/** The film stock: exposure, a little glow, the AgX curve, a warm-light cool-shadow grade, darker corners and grain. */
export const develop = `#version 300 es
precision highp float; uniform sampler2D uSum; uniform vec2 uRes; uniform float uFrame; out vec4 o;
vec3 at(vec2 p) { vec4 s = texelFetch(uSum, ivec2(clamp(p, vec2(0), uRes - 1.)), 0); return s.rgb / max(s.a, 1.); }
vec3 agx(vec3 v) {
  const mat3 A = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104);
  const mat3 B = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116);
  v = A * v; v = clamp((log2(max(v, 1e-10)) + 12.47393) / 16.5, 0., 1.); vec3 x2 = v * v, x4 = x2 * x2; v = 15.5 * x4 * x2 - 40.14 * x4 * v + 31.96 * x4 - 6.868 * x2 * v + .4298 * x2 + .1191 * v - .00232;
  float l = dot(v, vec3(.2126, .7152, .0722)); v = l + 1.3 * (pow(max(v, 0.), vec3(1.28)) - l * .97); return clamp(B * v, 0., 1.);
}
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 p = gl_FragCoord.xy; vec3 c = at(p), glow = vec3(0); float w = 0.;
  for (int i = 0; i < 40; i++) { float k = float(i) + .5, r = sqrt(k / 40.) * uRes.y * .035, a = k * 2.39996; float g = exp(-3. * k / 40.); glow += g * max(at(p + r * vec2(cos(a), sin(a))) - .9, 0.); w += g; }
  c += .16 * glow / w * vec3(1., .82, .62); vec2 q = p / uRes - .5; c *= 1.32 * (1. - .75 * dot(q, q)); c = agx(c);
  float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(c, c * mix(vec3(.93, .99, 1.07), vec3(1.05, 1., .94), smoothstep(.1, .7, l)), .8); c += (h(p + uFrame * 17.3) + h(p + uFrame * 5.1 + 91.) - 1.) * .022 * (1. - l * .6); o = vec4(c, 1.);
}`;
export const quad = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
