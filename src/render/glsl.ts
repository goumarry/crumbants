// ─────────────────────────────────────────────────────────────
// Bibliothèque GLSL partagée : bruit (lu dans une texture 3D au lieu
// d'être recalculé), éclairage, ombres, rendu des couleurs.
// ─────────────────────────────────────────────────────────────
export const NOISE = /* glsl */`
uniform highp sampler3D uNoise;           // r : bruit de valeur (16 cases) · g : fbm · b : cellules (8) · a : identifiant
#define TAU 6.2831853
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h31(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) { return texture(uNoise, p * .0625).r; }
float n2(vec2 p) { return texture(uNoise, vec3(p, 5.3) * .0625).r; }
float fbm(vec3 p) { return .55 * vn(p) + .3 * vn(p * 2.07 + 11.) + .15 * vn(p * 4.13 + 37.); }
float fbm(vec2 p) { return fbm(vec3(p, 2.7)); }
float fbm1(vec3 p) { return texture(uNoise, p * .25).g; }   // fbm en une lecture (période 4)
vec2 cells(vec3 p) { return texture(uNoise, p * .125).ba; } // distance au centre le plus proche, identifiant
vec2 cells(vec2 p) { return cells(vec3(p, 3.6)); }
`;

export const COLOR = /* glsl */`
// ACES (Stephen Hill), blanc à 6, puis saturation et contraste
vec3 grade(vec3 c) {
  c = vec3(dot(c, vec3(1.07494, .63824, .08681)), dot(c, vec3(.1368, 1.63501, .02819)), dot(c, vec3(.05112, .24089, 1.50799)));
  c = (c * (c + .0245786) - .000090537) / (c * (.983729 * c + .432951) + .238081);
  c = vec3(dot(c, vec3(1.60475, -.53108, -.07367)), dot(c, vec3(-.10208, 1.10813, -.00605)), dot(c, vec3(-.00327, -.07276, 1.07602)));
  c = clamp(c / .98, 0., 1.);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1.12);
  return clamp((c - .5) * 1.04 + .5, 0., 1.);
}
`;

export const LIGHT = /* glsl */`
uniform vec3 uSunDir, uSunCol, uLampPos, uLampCol;
uniform float uTime, uDusk;                         // uDusk : 0 plein jour → 1 soir d'orage
uniform samplerCube uEnv;
uniform highp sampler2DShadow uShadowA, uShadowB;   // A : décor (grande zone) · B : ce qui bouge (près de la caméra)
uniform mat4 uShadowMA, uShadowMB;
uniform vec4 uShadowT;                              // taille d'un texel : A (uv, monde), B (uv, monde)

float cloudShade(vec3 W);
float pcf(highp sampler2DShadow m, vec3 q, float t) {
#if QUALITY == 0
  return texture(m, q);
#else
  // tente 3 × 3 en 4 lectures bilinéaires
  return .25 * (texture(m, q + vec3(-.75, -.75, 0.) * t) + texture(m, q + vec3(.75, -.75, 0.) * t) + texture(m, q + vec3(-.75, .75, 0.) * t) + texture(m, q + vec3(.75, .75, 0.) * t));
#endif
}
// ombres des nuages qui passent sur la nappe
float cloudShade(vec3 W) { return mix(.66, 1., smoothstep(.36, .5, textureLod(uNoise, vec3((W.xz + W.y * .6) * .0021 + vec2(uTime * .0031, uTime * .0012), .31), 0.).g)); }
float sunShadow(vec3 W, vec3 N) {
  float slope = 1. - clamp(dot(N, uSunDir), 0., 1.);
  vec3 a = (uShadowMA * vec4(W + N * uShadowT.y * (1. + 2. * slope), 1.)).xyz;
  vec2 ea = smoothstep(vec2(.5), vec2(.46), abs(a.xy - .5));
  float s = mix(1., pcf(uShadowA, a, uShadowT.x), ea.x * ea.y * step(a.z, 1.));
  vec3 b = (uShadowMB * vec4(W + N * uShadowT.w * (1. + 2. * slope), 1.)).xyz;
  if (all(lessThan(abs(b - .5), vec3(.5)))) {
    vec2 eb = smoothstep(vec2(.5), vec2(.45), abs(b.xy - .5));
    s = min(s, mix(1., pcf(uShadowB, b, uShadowT.z), eb.x * eb.y));
  }
#if QUALITY > 0
  s *= cloudShade(W);
#endif
  return s;
}
struct Surf { vec3 col; float rough, metal, spec, sss, ao; vec3 glow; float rim, coat; };
Surf surf(vec3 col, float rough) { return Surf(col, rough, 0., .5, 0., 1., vec3(0.), 0., 0.); }

vec3 ambient(vec3 n) {
  vec3 side = vec3(.42, .47, .53), up = vec3(.44, .57, .78), down = vec3(.40, .29, .24);
  return (n.y > 0. ? mix(side, up, n.y) : mix(side, down, -n.y)) * mix(vec3(1.), vec3(.62, .46, .72), uDusk);
}
float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (3.14159 * d * d); }
vec3 envBrdf(vec3 f0, float rough, float nv) {
  vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
  float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  vec2 ab = vec2(-1.04, 1.04) * a + r.zw;
  return f0 * ab.x + ab.y;
}
vec3 fog(vec3 c, float d) { return mix(c, mix(vec3(.70, .82, .92), vec3(.52, .27, .30), uDusk), (1. - exp(-d * .00045)) * .8); }

vec3 lit(Surf s, vec3 N, vec3 G, vec3 W) {
  vec3 E = cameraPosition - W; float dist = length(E); vec3 V = E / dist;
  float nl = dot(N, uSunDir), nv = clamp(dot(N, V), .02, 1.), sh = sunShadow(W, G);
  vec3 dif = s.col * (1. - s.metal), f0 = mix(vec3(.08 * s.spec), s.col, s.metal);
  // diffus : léger débord dans les matières translucides
  float w = s.sss * .5, wrap = clamp((nl + w) / (1. + w), 0., 1.);
  vec3 sun = uSunCol * mix(1., s.ao, .35);
  vec3 c = dif * (sun * wrap * sh + ambient(N) * s.ao);
  c += s.col * s.sss * uSunCol * clamp(-nl, 0., 1.) * .8 * s.ao;   // lumière qui traverse
  // reflet du soleil
  float a = max(s.rough * s.rough, .02);
  vec3 H = normalize(uSunDir + V);
  float nh = clamp(dot(N, H), 0., 1.), lh = clamp(dot(uSunDir, H), 0., 1.), k = max(nl, 0.);
  vec3 F = f0 + (1. - f0) * pow(1. - lh, 5.);
  c += F * min(ggx(nh, a), 60.) * .25 / max(mix(k * nv, 1., a * .5), .05) * k * nv * sh * uSunCol;
  // reflet du ciel
  vec3 R = reflect(-V, N);
  float occ = clamp(pow(nv + s.ao, exp2(-16. * a - 1.)) - 1. + s.ao, 0., 1.);
  vec3 sky = mix(vec3(1.), vec3(.75, .45, .55), uDusk);
  c += textureLod(uEnv, R, s.rough * 6.).rgb * sky * envBrdf(f0, s.rough, nv) * occ;
  if (s.coat > 0.) {
    float fr = .04 + .96 * pow(1. - nv, 5.);
    c += s.coat * (textureLod(uEnv, R, .8).rgb * sky * fr * occ + min(ggx(nh, .02), 40.) * .012 * k * sh * uSunCol);
  }
  if (s.rim > 0.) c += s.rim * pow(1. - nv, 4.) * mix(vec3(.6), s.col, .5) * ambient(N) * s.ao;
  // lampe de la joueuse, sous terre
  if (uLampCol.r > 0.) {
    vec3 L = uLampPos - W; float d2 = dot(L, L); L *= inversesqrt(d2);
    float at = clamp(1. - d2 / 120., 0., 1.); at = at * at / (1. + d2 * .12);
    float ln = clamp(dot(N, L) * .8 + .2, 0., 1.);
    c += uLampCol * at * (dif * ln + F * ggx(clamp(dot(N, normalize(L + V)), 0., 1.), max(a, .06)) * .12);
  }
  return fog(c + s.glow, dist);
}
`;

export const BUMP = /* glsl */`
// relief : gradient d'une hauteur (unités monde) par dérivées écran
vec3 bump(vec3 N, vec3 W, float h) {
  vec3 sx = dFdx(W), sy = dFdy(W), r1 = cross(sy, N), r2 = cross(N, sx);
  float det = dot(sx, r1);
  if (abs(det) < 1e-10) return N;
  return normalize(abs(det) * N - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}
`;

// Matières des objets (numéro de matériau par sommet → table), motif dessiné dans le repère de l'objet
export const PROP = /* glsl */`
vec2 proj(vec3 p, vec3 n) { vec3 a = abs(n); return a.x > a.y && a.x > a.z ? p.zy : a.y > a.z ? p.xz : p.xy; }
// kind, échelle, relief dans m ; renvoie la hauteur du relief
float prop(inout Surf s, vec4 m, vec3 obj, vec3 n) {
  int kind = int(m.x + .5);
  if (kind == 16) return 0.;
  vec3 p = obj / m.y;
  float big = fbm1(p * .35), h = 0., px = length(fwidth(p));
#if QUALITY == 0
  s.col *= .95 + .1 * big;
  if (kind == 5) { s.metal = min(s.metal, .55); s.col = mix(s.col, vec3(.78, .8, .84), .3); }
  if (kind != 2 && kind != 14 && kind != 15) return 0.;
#endif
  vec2 uv = proj(p, n);
  if (kind == 1) {
    float warp = fbm(p * vec3(.15, .8, .8)) * 2.5, ring = fract((length(p.yz * vec2(1., 1.6)) + warp) * 2.2);
    float grain = smoothstep(0., .6, ring) * (1. - smoothstep(.75, 1., ring)), pores = vn(vec3(p.x * .6, p.y * 18., p.z * 18.));
    float fib = vn(vec3(p.x * 1.6, p.y * 46., p.z * 46.)), streak = smoothstep(.68, .86, vn(vec3(p.x * .35, p.y * 9., p.z * 9.) + 5.));
    s.col *= (.74 + .34 * grain + .1 * (big - .5)) * (.86 + .24 * fib); s.col = mix(s.col, s.col * vec3(.52, .44, .38), streak * .55);
    h = grain * .4 + fib * .35 - streak * .3; if (s.rough < .6) s.coat = .22; s.rough = clamp(s.rough + (pores - .5) * .15, .05, 1.);
  } else if (kind == 2) {
    vec2 q = uv * 1.6, c = floor(q), f = fract(q);
    bool hz = mod(c.x + c.y, 2.) < 1.;
    float ac = hz ? f.y : f.x, al = hz ? f.x : f.y, strand = sin(3.14159 * ac), fib = sin(3.14159 * fract(ac * 3.));
    h = strand * .8 + fib * .2 + sin(al * 3.14159) * .15;
    s.col *= (.62 + .42 * strand) * (.9 + .12 * fib) * (.92 + .16 * vn(vec3(c * 3.1, 1.)));
    s.col = mix(s.col, s.col * vec3(.7, .55, .4), (1. - strand) * .5); s.rough = .7;
  } else if (kind == 3) {
    vec2 sp = cells(p * 14.); float speck = (1. - smoothstep(.1, .2, sp.x)) * step(.86, sp.y);
    s.col *= .95 + .09 * big; s.col = mix(s.col, s.col * vec3(.5, .36, .24), speck * .65); s.col *= mix(vec3(.9, .88, .86), vec3(1.), smoothstep(.45, 1., s.ao));
    s.rough *= .7 + .6 * big; s.spec = .6; s.sss = .05; s.coat = .5; h = big * .5 - speck * .2;
  } else if (kind == 4 || kind == 14) {
    if (kind == 14) {
      vec2 g = uv * 2., fw = fwidth(g) + 1e-4, st = clamp((abs(fract(g) - .5) - .25) / fw + .5, 0., 1.);
      s.col = mix(mix(s.col, vec3(.93, .87, .76), .5 * (2. - st.x - st.y)), s.col, st.x * st.y);
    }
    vec2 q = uv * 7.; float wx = sin(q.x * 3.14159) * .5 + .5, wy = sin(q.y * 3.14159) * .5 + .5;
    float weave = mix(wx, wy, step(.5, fract((floor(q.x) + floor(q.y)) * .5))), far = smoothstep(.3, .8, length(fwidth(q)));
    weave = mix(weave, .5, far); s.col *= .86 + .18 * weave + .06 * (big - .5); h = weave * .5 * (1. - far); s.rough = .92; s.spec = .3; s.sss = .1; s.rim = .15;
  } else if (kind == 5) {
    float br = vn(vec3(p.x * .4, p.y * 40., p.z * 40.));
    float sm = fbm(p * 1.3), scr = smoothstep(.84, .95, vn(vec3(p.x * 1.1 + p.y * 3., p.y * 30., p.z * 30.)));
    s.col *= .92 + .12 * br; s.rough = clamp(s.rough + (sm - .45) * .3 + scr * .15, .12, 1.); h = br * .12 + scr * .1;
    s.col = mix(s.col, vec3(.8, .82, .85), .22) * mix(.72, 1., smoothstep(.3, .95, s.ao)); s.metal = min(s.metal, .72); s.spec = .8;
  } else if (kind == 6) {
    float hole = 1. - smoothstep(.08, .18, cells(p * 3.).x), g = vn(p * 9.);
    vec2 gr = cells(p * 5. + 3.); float len = smoothstep(.72, .84, vn(vec3(p.x * 6., p.y * 1.3, p.z * 1.3) + 9.));
    s.col *= (.78 + .3 * g) * (.84 + .32 * gr.y) * (1. - hole * .62); s.col = mix(s.col, s.col * vec3(.34, .24, .17), len * .8); h = -hole * .8 + g * .3 - len * .7; s.rough = .9;
  } else if (kind == 7) {
    float brown = fbm(p * .8), pore = 1. - smoothstep(.05, .14, cells(p * 4.).x);
    s.col = mix(s.col * 1.08, s.col * vec3(.66, .46, .3), smoothstep(.35, .75, brown)) * (1. - pore * .25);
    h = -pore * .4; s.rough = clamp(s.rough - brown * .2, .2, 1.); s.sss = .12;
  } else if (kind == 8) {
    float d = smoothstep(0., .5, cells(p * 5.).x);
    s.col *= .92 + .12 * big + .04 * d; h = d * .3; s.rough *= .8 + .4 * (1. - d); s.spec = .6; s.sss = .3; s.coat = .4;
  } else if (kind == 9) {
    float g = vn(p * 6.), g2 = vn(p * 19.);
    s.col *= .78 + .28 * g + .12 * (big - .5); s.col = mix(s.col, s.col * 1.25, smoothstep(.8, .88, g2) * .6); h = g * .5 + g2 * .3; s.rough = .92;
    // terre des grandes pièces : brindilles prises dedans, petits cailloux
    if (abs(m.y - .6) < .01) { s.col = mix(s.col, vec3(.16, .092, .046) * (.7 + .6 * g), .7); float a = floor(vn(p * .7) * 6.) * .6; vec2 u = uv; float f = smoothstep(.66, .82, vn(vec3(dot(u, vec2(cos(a), sin(a))) * 2.4, 3., dot(u, vec2(-sin(a), cos(a))) * 22.))); vec2 c = cells(p * 3.); float b = (1. - smoothstep(.16, .26, c.x)) * step(.74, c.y); s.col = mix(s.col, vec3(.34, .18, .07), f * .6); s.col = mix(s.col, mix(vec3(.3, .26, .2), vec3(.46, .37, .25), fract(c.y * 9.)), b); h += f * .6 + b * .9; }
  } else if (kind == 10) {
    float f = vn(vec3(p.x * 30., p.y * 3., p.z * 30.)) * .5 + vn(p * 12.) * .5;
    s.col *= .94 + .08 * f; h = f * .15; s.rough = .85; s.sss = .1;
  } else if (kind == 11) { s.col *= .97 + .05 * big; s.spec = .55; s.coat = .25; }
  else if (kind == 12) {
    float vein = 1. - smoothstep(0., .05, abs(fract(uv.x * 2. + abs(uv.y) * 1.2) - .5)), net = 1. - smoothstep(.05, .16, cells(p * 5.).x), blot = smoothstep(.5, .72, fbm(p * .8 + 3.));
    s.col *= .84 + .3 * big; s.col = mix(s.col, s.col * vec3(.5, .34, .24), blot * .65); s.col = mix(s.col, s.col * 1.4, vein * .6); h = vein * .5 + net * .12 + big * .3; s.sss = .5;
  } else if (kind == 13) {
    float c = cells(p * 6.).x, f = h31(floor(p * 6. + .5));
    s.col *= .92 + .1 * f; h = (1. - c) * .6; s.rough = .25 + .3 * f; s.spec = .8; s.sss = .3;
  } else if (kind == 15) { s.rough = .05; s.spec = .7; s.sss = .6; s.rim = .3; s.coat = .5; }
  else s.col *= .96 + .06 * big;
  return h * m.z * .03 * m.y * (1. - smoothstep(.02, .12, px));
}
`;
