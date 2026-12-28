// Pâtisserie procédurale : un programme par recette (STYLE), donc aucun branchement inutile à l'image.
//   0 galette · 1 forêt-noire · 2 fraisier · 3 matcha · 4 citron meringué · 5 myrtille
// Quand la caméra est dans la pâte, CAP_GLSL peint cette pâte devant elle : un gâteau plein, percé du seul halo.
// Trois aspects : le dessus d'origine, le flanc d'origine et l'intérieur croqué (strates selon la hauteur).
export const CAKE_GLSL = { fdecl: /* glsl */`
uniform vec3 crust, glaze, fill, accent, chunk; uniform vec2 center;
const float R = 38.;
float gPx;  // taille d'un pixel en unités monde : les motifs trop fins sont lissés
float lodk(float f) { return 1. - smoothstep(.25, .6, gPx * f); }
float bnoise(vec3 p, float f) { return mix(.5, vn(p * f), lodk(f)); }
vec3 ring_local(vec2 rel, float rr0, float n) {
 float th = atan(rel.y, rel.x);
 float k = floor(th / TAU * n + 0.5);
 float a = k * TAU / n;
 vec2 c = vec2(cos(a), sin(a)) * rr0;
 vec2 d = rel - c;
 vec2 rad = vec2(cos(a), sin(a));
 return vec3(dot(d, rad), dot(d, vec2(-rad.y, rad.x)), k);
}

void top_look(vec3 w, float rr, float th, out vec3 col, out float rough, out float h, out float sss) {
 float r = rr / R;
 float big = fbm(w * 0.18 + 3.0);
 vec2 rel = w.xz - center;
 sss = 0.08;
 #if STYLE == 0

  // galette : rayons courbes depuis un médaillon, frise de chevrons au bord
  float ang = th + rr * 0.042;
  float nR = 22.0;
  float rc = fract(ang / TAU * nR);
  float gd = min(rc, 1.0 - rc) * TAU * max(rr, 1.0) / nR; // distance (unités) au sillon
  float rays = smoothstep(5.2, 6.2, rr) * (1.0 - smoothstep(29.5, 30.5, rr));
  float s = th * 32.5; // abscisse curviligne sur la frise
  float t = rr - 30.8;
  float chev = fract(s / 2.4 + abs(t - 2.4) * 0.55);
  float cd = min(chev, 1.0 - chev) * 2.4;
  float band = smoothstep(30.8, 31.3, rr) * (1.0 - smoothstep(35.6, 36.2, rr));
  float ring1 = abs(rr - 30.6), ring2 = abs(rr - 5.6), ring3 = abs(rr - 3.2);
  float groove = rays * (1.0 - smoothstep(0.1, 0.32, gd));
  groove = max(groove, band * (1.0 - smoothstep(0.1, 0.3, cd)));
  groove = max(groove, 1.0 - smoothstep(0.08, 0.22, min(ring1, min(ring2, ring3))));
  // petits losanges du médaillon
  vec2 q = mat2(vec2(0.7071, -0.7071), vec2(0.7071, 0.7071)) * rel / 1.15;
  vec2 fq = abs(fract(q) - 0.5);
  float lat = (1.0 - smoothstep(3.0, 3.2, rr)) * (1.0 - smoothstep(0.0, 0.07, min(0.5 - fq.x, 0.5 - fq.y)));
  groove = max(groove, lat * 0.9);
  // bourrelets entre les sillons, bord plus doré
  float pillow = rays * smoothstep(0.0, 1.2, gd) + band * smoothstep(0.0, 0.7, cd) + (1.0 - rays - band) * 0.6;
  h = pillow * 0.6 - groove * 0.5;
  vec3 dark = vec3(0.34, 0.11, 0.015);
  vec3 gold = vec3(0.74, 0.36, 0.06);
  vec3 pale = vec3(0.86, 0.56, 0.22);
  col = mix(gold, dark, clamp(big * 1.3 - 0.25 + r * r * 0.35, 0.0, 1.0));
  // la dorure s'accumule au bord des sillons (plus foncée), le sillon s'ouvre sur la pâte claire
  float edgeDark = rays * (1.0 - smoothstep(0.25, 0.7, gd)) * (1.0 - groove);
  col = mix(col, dark, edgeDark * 0.55 + (1.0 - pillow) * 0.2 * (1.0 - groove));
  col = mix(col, pale, groove * 0.7);
  rough = mix(0.36, 0.65, groove);
  sss = 0.12;
 
#elif STYLE == 1

  // forêt-noire : glaçage chocolat brillant, copeaux au centre,
  // couronne de rosaces de chantilly surmontées d'une cerise
  vec2 c = cells(rel * 0.9);
  float flake = (1.0 - smoothstep(13.0, 14.0, rr)) * smoothstep(0.1, 0.45, c.x);
  col = glaze * (0.85 + 0.3 * big);
  float swirl = sin(th * 6.0 + rr * 0.25 + big * 4.0);
  col *= 1.0 + 0.1 * swirl;
  col = mix(col, chunk * 0.3 + vec3(0.16, 0.08, 0.04), flake * (0.5 + 0.5 * c.y));
  h = flake * 0.6;
  rough = mix(0.22, 0.6, flake);
  sss = 0.08;
 
#elif STYLE == 2

  // fraisier : pâte d'amande rose satinée, couronne de fraises coupées, perles de crème au bord
  vec3 pink = mix(glaze, accent, 0.42);
  float sugar = smoothstep(0.82, 0.9, bnoise(w, 6.0)) * 0.6;
  col = pink * (0.92 + 0.14 * big);
  col = mix(col, vec3(1.0), sugar * 0.35);
  h = sugar * 0.1;
  rough = 0.4;
  sss = 0.2;
  float pip = fract(th * 70.0 / TAU);
  float beadZone = smoothstep(34.5, 35.0, rr) * (1.0 - smoothstep(36.6, 37.1, rr));
  float bead = (1.0 - smoothstep(0.25, 0.5, abs(pip - 0.5) * 2.0)) * beadZone;
  col = mix(col, vec3(0.97, 0.94, 0.9), beadZone);
  h += bead * 0.7;
 
#elif STYLE == 3

  // matcha : glaçage vert velouté poudré, décor en treillis crème
  vec2 q = rel / 3.0;
  vec2 f = abs(fract(q) - 0.5);
  float lat = (1.0 - smoothstep(0.03, 0.08, min(f.x, f.y))) * (1.0 - smoothstep(25.0, 26.0, rr)) * smoothstep(8.0, 9.0, rr);
  float dust = bnoise(w, 9.0);
  h = lat * 0.35 + (dust - 0.5) * 0.08;
  col = glaze * (0.82 + 0.3 * dust) * (0.95 + 0.1 * big);
  col = mix(col, accent, lat * 0.9);
  rough = mix(0.85, 0.4, lat);
  sss = 0.1;
 
#elif STYLE == 4

  // citron meringué : meringue italienne pochée en flammes, pointes toastées au chalumeau
  vec3 rl = ring_local(rel, max(4.0, floor(rr / 3.2) * 3.2 + 1.6), max(6.0, floor(rr / 3.2 * 2.0 + 0.5) * 3.0));
  float d = length(rl.xy);
  float ang = atan(rl.y, rl.x);
  float flame = 1.0 - smoothstep(0.0, 1.7, d + 0.35 * sin(ang * 3.0 + d * 3.0));
  h = flame * 1.6;
  vec3 cream = vec3(0.98, 0.93, 0.80);
  vec3 toast = vec3(0.55, 0.25, 0.07);
  float burn = smoothstep(0.45, 0.9, flame + (big - 0.5) * 0.4);
  col = mix(cream, mix(vec3(0.85, 0.6, 0.3), toast, smoothstep(0.75, 1.0, flame)), burn * 0.9);
  col *= mix(0.85, 1.0, flame);
  rough = 0.5;
  sss = 0.3;
#else
  // myrtille cosmique : glaçage miroir violet, galaxie et étoiles
  float neb = fbm(vec3(rel * 0.08, 1.0) + vec3(big));
  col = mix(glaze * 0.55, accent * 0.9, smoothstep(0.45, 0.8, neb));
  col = mix(col, vec3(0.95, 0.45, 0.75), smoothstep(0.62, 0.85, fbm(vec3(rel * 0.12, 4.0))) * 0.35);
  vec2 c = cells(rel * 1.4);
  float star = (1.0 - smoothstep(0.0, 0.06 + 0.05 * c.y, c.x)) * step(0.72, c.y);
  col += vec3(1.0, 0.95, 0.85) * star * 2.0;
  h = 0.0;
  rough = 0.06;
#endif
}

void side_look(vec3 w, float rr, float th, out vec3 col, out float rough, out float h, out float sss) {
 float s = th * R; // abscisse le long du flanc
 vec3 cp = vec3(s, w.y, rr);
 float nn = fbm(vec3(s * 0.35, w.y * 0.6, 1.0));
 sss = 0.1;
 #if STYLE == 0

  // feuilletage : bord pincé au couteau (entailles régulières), petites feuilles courtes et irrégulières
  float sl = s / 2.9 + (nn - 0.5) * 0.35, sf = abs(fract(sl) - 0.5) * 2.0;              // 1 au creux d'une entaille
  float notch = smoothstep(0.62, 1.0, sf) * (1.0 - smoothstep(6.8, 8.2, w.y)), puff = 1.0 - sf * sf;
  float y = w.y + puff * 0.28 + (n2(vec2(s * 0.8, 1.0)) - 0.5) * 0.5;
  float aa = lodk(9.0), id = floor(y * 2.6), f = fract(y * 2.6);
  float x = s * 1.5 + h21(vec2(id, 3.0)) * 40.0, len = n2(vec2(x, id * 3.7));             // feuilles courtes, décalées d'un rang à l'autre
  float lip = smoothstep(0.5, 0.82, f) * (1.0 - smoothstep(0.84, 1.0, f)) * smoothstep(0.42, 0.72, len), under = smoothstep(0.0, 0.1, f) * (1.0 - smoothstep(0.1, 0.36, f)) * smoothstep(0.5, 0.8, n2(vec2(x + 9.0, id)));
  float bake = fbm(vec3(s * 0.16, w.y * 0.3, 9.0));
  vec3 golden = vec3(0.77, 0.37, 0.066), deep = vec3(0.44, 0.165, 0.025), light = vec3(0.94, 0.62, 0.25);
  col = mix(golden, light, (0.3 * puff + 0.35 * (1.0 - bake)) * 0.8);
  col = mix(col, light, lip * 0.45 * aa);
  col = mix(col, deep, under * 0.35 * aa);
  col = mix(col, deep, notch * 0.55);
  col = mix(col, vec3(0.6, 0.27, 0.05), smoothstep(5.0, 8.5, w.y + (nn - 0.5) * 2.5) * 0.55); // haut plus doré
  col *= mix(0.8, 1.0, smoothstep(0.0, 1.2, w.y));
  h = puff * 0.55 - notch * 0.25 + (lip * 0.22 - under * 0.2) * aa;
  rough = 0.6;
  sss = 0.15;
 
#elif STYLE == 1

  // forêt-noire : copeaux de chocolat collés sur la crème
  vec2 c = cells(vec2(s * 0.9, w.y * 0.45));
  float flake = smoothstep(0.08, 0.4, c.x);
  h = flake * 0.6;
  col = mix(chunk * 0.25 + vec3(0.2, 0.11, 0.06), glaze * 1.8 + vec3(0.06, 0.03, 0.01), flake * (0.3 + 0.7 * c.y));
  col = mix(vec3(0.9, 0.86, 0.8), col, smoothstep(0.03, 0.12, c.x));
  rough = 0.6;
 
#elif STYLE == 2

  // fraisier : fraises coupées en deux contre la crème, génoise en bas
  float sc = s / 3.2;
  vec2 q = vec2(fract(sc) - 0.5, (w.y - 5.6) / 3.0);
  float tri = length(q * vec2(1.0, 0.85) + vec2(0.0, q.y * q.y * 0.35));
  float straw = 1.0 - smoothstep(0.36, 0.4, tri + q.y * 0.12);
  float heart = 1.0 - smoothstep(0.08, 0.26, length(vec2(q.x, q.y + 0.05) * vec2(2.4, 0.8)));
  vec3 cream = fill * 1.05;
  col = cream * (0.95 + 0.08 * nn);
  col = mix(col, mix(chunk, accent * 1.1, 0.4), straw);
  col = mix(col, vec3(1.0, 0.7, 0.72), straw * heart * 0.8);
  float seeds = (1.0 - smoothstep(0.0, 0.05, cells(vec2(s, w.y) * 2.5).x)) * straw * (1.0 - heart);
  col = mix(col, vec3(1.0, 0.86, 0.5), seeds);
  float sponge = 1.0 - smoothstep(1.4, 1.7, w.y);
  col = mix(col, crust * (0.9 + 0.2 * bnoise(cp, 3.0)), sponge);
  h = straw * 0.5 + sponge * (bnoise(cp, 4.0) - 0.5) * 0.3;
  rough = mix(0.5, 0.25, straw);
  sss = 0.25;
 
#elif STYLE == 3

  // matcha : strates fines visibles (biscuit, crème, ganache)
  float L = w.y * 0.9;
  float f = fract(L);
  col = mix(glaze * 0.75, accent, step(0.55, f));
  col = mix(col, crust * 0.8, (1.0 - step(0.12, f)) * 0.8);
  col *= 0.92 + 0.12 * nn;
  h = step(0.55, f) * 0.15;
  rough = 0.6;
 
#elif STYLE == 4

  // citron : fond de tarte sablé cannelé, doré
  float flute = sin(s * 2.0);
  h = flute * 0.35;
  col = crust * (0.9 + 0.12 * flute + 0.15 * nn);
  col = mix(col, crust * 0.6, smoothstep(0.6, 0.9, bnoise(cp, 2.0)) * 0.3);
  rough = 0.7;
#else
  // myrtille : coulures de glaçage violet sur la mousse
  float drip = 6.6 - (2.0 + 2.6 * n2(vec2(s * 0.7, 3.0)) + 1.2 * step(0.7, n2(vec2(s * 2.1, 1.0))));
  float glz = smoothstep(drip - 0.08, drip + 0.08, w.y);
  col = mix(fill * (0.9 + 0.1 * nn), glaze * 0.6, glz);
  float berry = (1.0 - smoothstep(0.18, 0.24, cells(vec2(s, w.y) * 0.8).x)) * (1.0 - glz);
  col = mix(col, chunk * 1.6, berry);
  h = glz * 0.25 + berry * 0.4;
  rough = mix(0.6, 0.08, glz);
#endif
}

void inner_look(vec3 w, out vec3 col, out float rough, out float h, out float sss) {
 float nn = fbm(w * 1.3);
 float yy = w.y + (fbm(w * 0.4 + 5.0) - 0.5) * 0.8;
 float grain = bnoise(w, 7.0) * 0.6 + mix(0.5, vn(w * 15.0 + 3.0), lodk(15.0)) * 0.4;
 sss = 0.1;
 rough = 0.8;
 #if STYLE == 0

  bool pastry = yy < 1.6 || yy > 10.4;
  if (pastry) {
   float f = fract(yy * 7.0 + nn * 2.0);
   float sheet = mix(.6, smoothstep(0.0, 0.3, f) * (1.0 - smoothstep(0.6, 1.0, f)), lodk(9.));
   // feuilletage vu en coupe : feuilles fines et dorées, les creux à peine plus sombres
   col = mix(crust * 0.9, mix(crust, vec3(1.0, 0.93, 0.75), 0.35), sheet) * (0.96 + 0.08 * grain);
   h = sheet * 0.1 + (grain - 0.5) * 0.15;
  } else {
   // frangipane : crème d'amande, grain sablé, éclats d'amande
   col = fill * (0.95 + 0.08 * grain) * vec3(1.03, 1.0, 0.94);
   float almond = smoothstep(0.78, 0.82, fbm(w * 0.9 + 17.0));
   col = mix(col, vec3(0.97, 0.9, 0.74), almond);
   col = mix(col, accent, (1.0 - smoothstep(0.4, 0.75, abs(yy - 6.0))) * 0.35);
   h = (grain - 0.5) * 0.25 + almond * 0.3;
  }
 
#elif STYLE == 1

  // génoise chocolat / chantilly / cerises
  float L = mod(yy, 4.0);
  if (L > 2.7) { col = accent * (0.95 + 0.06 * grain); h = (grain - 0.5) * 0.15; rough = 0.55; sss = 0.3; }
  else { col = crust * (0.8 + 0.4 * grain); h = (grain - 0.5) * 0.6; }
  vec2 ch = cells(w * 0.45);
  float cherry = (1.0 - smoothstep(0.22, 0.26, ch.x)) * step(0.55, ch.y);
  col = mix(col, chunk * (0.85 + 0.3 * grain), cherry);
  rough = mix(rough, 0.25, cherry);
 
#elif STYLE == 2

  // génoise / mousseline / fraises
  if (yy < 1.6 || (yy > 10.0 && yy < 11.2)) { col = crust * (0.92 + 0.2 * grain); h = (grain - 0.5) * 0.6; }
  else if (yy >= 11.2) { col = glaze; h = 0.0; rough = 0.45; }
  else {
   col = fill * (0.96 + 0.06 * grain); h = (grain - 0.5) * 0.12; rough = 0.5; sss = 0.3;
   vec2 st = cells(w * 0.3);
   float straw = 1.0 - smoothstep(0.3, 0.34, st.x);
   col = mix(col, mix(accent, vec3(1.0, 0.75, 0.75), 1.0 - smoothstep(0.0, 0.25, st.x)), straw);
   h += straw * 0.2;
  }
 
#elif STYLE == 3

  float L = fract(yy * 0.75);
  col = L < 0.45 ? glaze * (0.75 + 0.3 * grain) : (L < 0.6 ? crust * (0.8 + 0.3 * grain) : accent * (0.95 + 0.06 * grain));
  h = (grain - 0.5) * 0.3;
 
#elif STYLE == 4

  if (yy < 1.8) { col = crust * (0.85 + 0.3 * grain); h = (grain - 0.5) * 0.6; }
  else if (yy < 7.8) { col = fill * (0.97 + 0.05 * grain); h = 0.0; rough = 0.3; sss = 0.35; }
  else { col = mix(glaze, vec3(1.0), 0.5) * (0.95 + 0.06 * grain); h = (nn - 0.5) * 0.3; rough = 0.6; sss = 0.3; }
#else
  col = mix(fill, glaze * 0.8, smoothstep(0.4, 0.7, nn)) * (0.9 + 0.15 * grain);
  vec2 b = cells(w * 0.7);
  float berry = (1.0 - smoothstep(0.17, 0.21, b.x)) * step(0.4, b.y);
  col = mix(col, chunk * 1.3, berry);
  if (yy < 1.6) col = crust * (0.85 + 0.25 * grain);
  h = (grain - 0.5) * 0.3 + berry * 0.3;
#endif
}

`, frag: /* glsl */`
gPx = length(fwidth(W));
if (!gl_FrontFacing) {
  // vue de l'intérieur : la pâte tranchée à la hauteur de la fourmi
  vec3 a = uCut.xyz - cameraPosition, q = W - cameraPosition; float L = length(a), t = dot(q, a) / L; vec3 Q = cameraPosition + q * min(1., L / max(t, .02));
  vec3 ci; float ri, hi, si; inner_look(Q, ci, ri, hi, si); float dq = distance(Q, uCut.xyz);
  outC = vec4(grade(ci * vec3(.50, .40, .34) * mix(.28, 1., exp(-dq * .22))), 1.); return;
}
vec2 rel = W.xz - center; float rr = length(rel), th = atan(rel.y, rel.x), orig = smoothstep(.5, .95, vS.b);
vec3 col; float rough, h, sss;
if (orig > .01) {
  vec3 ct, cs; float rt, rs, ht, hs, st, ss, up = smoothstep(.22, .5, G.y);
  if (up > .001) top_look(W, rr, th, ct, rt, ht, st); else { ct = vec3(0.); rt = ht = st = 0.; }
  if (up < .999) side_look(W, rr, th, cs, rs, hs, ss); else { cs = vec3(0.); rs = hs = ss = 0.; }
  col = mix(cs, ct, up); rough = mix(rs, rt, up); h = mix(hs, ht, up); sss = mix(ss, st, up);
  if (orig < .99) { vec3 ci; float ri, hi, si; inner_look(W, ci, ri, hi, si); col = mix(ci, col, orig); rough = mix(ri, rough, orig); h = mix(hi, h, orig); sss = mix(si, sss, orig); }
} else inner_look(W, col, rough, h, sss);
float ao = vS.r, cave = vS.g;
// entre la croûte et la mie : un mince liseré caramélisé
{ float rim = smoothstep(.05, .45, vS.b) * (1. - smoothstep(.55, .98, vS.b)); col = mix(col, crust * vec3(.5, .36, .26), rim * .55); h -= rim * .3; }
#if QUALITY > 0
  // mie ouverte : bulles d'air de deux tailles, sombres au fond, au bord luisant
  if (orig < .9) {
    float in1 = 1. - orig, lb = lodk(2.6), ls = lodk(6.); vec2 b1 = cells(W * vec3(1.7, 2.3, 1.7)), b2 = cells(W * vec3(4.6, 5.8, 4.6) + 7.);
    float o1 = (1. - smoothstep(.12, .13 + .3 * b1.y, b1.x)) * step(.42, b1.y) * lb, o2 = (1. - smoothstep(.12, .36, b2.x)) * step(.3, b2.y) * ls, air = max(o1, o2 * .7) * in1;
    col *= 1. - .5 * air; h -= (o1 * 1.1 + o2 * .45) * in1; rough = mix(rough, .95, air);
    h += (fbm1(W * .22) - .5) * 1.6 * in1;   // arrachements plus larges
  }
  float near = lodk(22.), fine = vn(W * 22.) * .7 + mix(.5, vn(W * 47. + 5.), lodk(47.)) * .3;
  h += (fine - .5) * .1 * near * (1. - orig * .7);
  col *= mix(1., .97 + .05 * fine, near * (1. - orig * .6));
  vec3 nb = bump(N, W, h * .12); float ca = dot(nb, N);
  N = ca < .9 ? normalize(mix(N, nb, .1 / max(1e-3, 1. - ca))) : nb;    // relief plafonné : pas de faux plis
  if (orig < .5 && near > 0.) {
    // éclats de sucre qui scintillent
    vec3 gp = W * 9., gi = floor(gp); vec3 V = normalize(cameraPosition - W);
    vec3 fn = normalize(vec3(h31(gi + .3), h31(gi + 5.1), h31(gi + 8.7)) - .5);
    s.glow += vec3(1., .95, .8) * step(.93, h31(gi)) * (1. - smoothstep(.08, .22, length(fract(gp) - .5))) * pow(max(0., dot(reflect(-V, normalize(N + fn * .8)), V)), 12.) * near * (1. - orig) * 1.4;
  }
#endif
rough = mix(rough * mix(1., .75, cave), rough, orig);
s.col = col * mix(1., ao, .25) * mix(1., .9, cave); s.rough = rough; s.spec = mix(.45, .6, orig); s.sss = sss;
s.ao = ao * mix(1., .55, cave); s.glow += col * vec3(1., .74, .46) * cave * ao * (.16 + .34 * max(N.y, 0.));   // au fond des galeries : lumière chaude filtrée par la pâte
 s.coat = orig * .4 * step(rough, .3);
#if QUALITY > 0
  // éclats de sucre candi pris dans les parois : ils brillent dans le noir
  if (cave > .3) {
    vec3 cp = W * .82; vec2 cr = cells(cp); float on = step(.8, cr.y), d = cr.x, sz = .05 + .05 * fract(cr.y * 37.);
    float gem = (1. - smoothstep(sz * .8, sz, d)) * on, aura = exp(-d * 7.) * on, pulse = .75 + .25 * sin(uTime * 1.4 + cr.y * 60.);
    vec3 tint = mix(vec3(1., .5, .12), mix(accent, vec3(1., .3, .5), .45), step(.5, fract(cr.y * 91.)));
    s.col = mix(s.col, tint, gem); s.rough = mix(s.rough, .12, gem); s.glow += tint * (gem * 1.5 + aura * .3) * cave * pulse; s.coat = max(s.coat, gem);
  }
#endif` };

const F = CAKE_GLSL.fdecl, cutF = (a: string, b?: string) => F.slice(F.indexOf(a), b ? F.indexOf(b) : undefined);
export const CAP_GLSL = { fdecl: `uniform vec4 uCap, uCut; ${cutF('uniform vec3 crust', 'vec3 ring_local')} ${cutF('void inner_look')}`, frag: /* glsl */`
vec3 a = uCap.xyz - cameraPosition, q = W - cameraPosition; float L = length(a), t = max(dot(q, a) / L, .001), k = length(q - a / L * t) / t / uCap.w;
if (1. - smoothstep(.74, 1., k) > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * .98 + .01) discard;
vec3 Q = cameraPosition + q * (L / t); gPx = length(fwidth(Q));
vec3 c; float r, h, z; inner_look(Q, c, r, h, z); float under = min(1., uLampCol.x);
vec3 soft = mix(mix(fill, crust, .5), vec3(dot(c, vec3(.33))) * 1.05, .15); float edge = smoothstep(2.6, 1., k);
c = mix(soft * (.94 + .12 * fbm(Q * .5)), c, .1 + .5 * edge); // les strates s'estompent loin du halo : le regard reste sur la fourmi
// tranche éclairée près du halo, puis de plus en plus sombre : on est dans la masse
c *= mix(vec3(.80, .74, .68), vec3(.52, .42, .35), under) * (.92 + .5 * (h - .1)) * mix(.34, 1., exp(-max(0., k - 1.) * .7));
c = mix(c, c * vec3(1.25, 1.12, .95), smoothstep(1.25, 1., k)); ink = 0.; s.col = c;` };
