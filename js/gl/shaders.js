// シェーダー（GLSL ES 3.0）
// ワールドざひょう = ゲームと おなじ（x みぎ, y した, z てまえ）。うえ = -y。

export const COMMON = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
uniform mat4 u_proj;
uniform vec4 u_eye;      // xyz: め の いち（w=1）／ w=0 の ときは め への むき
uniform vec3 u_sunDir;   // ひかりへ むかう むき
uniform vec3 u_sunCol;
uniform vec3 u_zen, u_hor, u_gnd;
uniform mat4 u_shMat;
uniform sampler2DShadow u_shTex;
uniform vec4 u_shP;      // x: ぼかし はんけい(uv) y: バイアス z: つよさ w: 1/かいぞうど
uniform vec4 u_fog;      // rgb, a: こさ（がめんの たかさ あたり）
uniform vec4 u_fx;       // x: じかん y: ぬれ z: こもれび w: コースティクス
uniform vec4 u_fx2;      // x: こもれびの おおきさ y: そざいの スタイル z: リムライト w: がめんの たかさ（ワールド）
uniform vec4 u_fx3;      // x: フォグの はじまり y: そらの くも z: ほしぞら w: ふんいき（0 そと 1 へや）
uniform vec4 u_tx;       // しつかんの きょうちょう: しゅるい（1 すけ 2 ぬれ 3 ざらざら 4 せんい 5 くっせつ 6 こな 7 きんぞく 8 ふるび）, つよさ, -, -

const float PI = 3.14159265;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
vec3 hash33(vec3 p3){ p3 = fract(p3 * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec3(7.1, 3.3, 5.7); a *= .5; } return s / .9375; }
float fbm2(vec3 p){ return (vnoise(p) * .6 + vnoise(p * 2.07 + 3.1) * .4); }
// ボロノイ: x=いちばん ちかい きょり, y=2ばんめ, z=セルの らんすう
vec3 voro(vec3 p){
  vec3 i = floor(p), f = fract(p); float d1 = 9., d2 = 9., id = 0.;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(x, y, z); vec3 o = hash33(i + g); vec3 r = g + o - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = o.x + o.y * .37; } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), fract(id));
}
vec3 viewDir(vec3 P){ return u_eye.w > .5 ? normalize(u_eye.xyz - P) : normalize(u_eye.xyz); }

vec3 skyBase(vec3 d){
  float up = -d.y;
  vec3 c = mix(u_hor, u_zen, pow(clamp(up, 0., 1.), .5));
  return mix(c, u_gnd, smoothstep(.02, -.2, up));
}
vec3 skyRefl(vec3 d, float rough){
  vec3 c = skyBase(d);
  float sd = max(dot(d, u_sunDir), 0.);
  float sharp = mix(900., 6., clamp(rough * 1.6, 0., 1.));
  c += u_sunCol * pow(sd, sharp) * mix(3., .08, clamp(rough * 2., 0., 1.)) * step(-.05, -d.y);
  return c;
}

const vec2 POI[8] = vec2[8](vec2(-.326,-.406), vec2(-.840,-.074), vec2(-.696,.457), vec2(-.203,.621), vec2(.962,-.195), vec2(.473,-.480), vec2(.519,.767), vec2(.185,-.893));
float shadowAt(vec3 P, vec3 N, vec2 fc){
  if (u_shP.z < .01) return 1.;
  vec4 sp = u_shMat * vec4(P + N * u_shP.y, 1.);
  vec3 s = sp.xyz * .5 + .5;
  if (s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1. || s.z > 1. || s.z < 0.) return 1.;
  float a = hash12(fc) * 6.2832; float ca = cos(a), sa = sin(a);
  mat2 R = mat2(ca, -sa, sa, ca);
  float sum = texture(u_shTex, s);
  for (int i = 0; i < 8; i++) sum += texture(u_shTex, vec3(s.xy + R * POI[i] * u_shP.x, s.z));
  float e = min(min(s.x, 1. - s.x), min(s.y, 1. - s.y));
  return mix(1., sum / 9., u_shP.z * smoothstep(0., .04, e));
}
// こもれび（はっぱの かげ）と コースティクス（みずの ひかりの あみ）
float gobo(vec3 P){
  if (u_fx.z < .01) return 1.;
  vec3 q = vec3((P.xz + P.y * u_sunDir.xz / max(-u_sunDir.y, .2)) / u_fx2.x, u_fx.x * .12);
  q.xy += vec2(sin(u_fx.x * .7 + q.y * 2.) , cos(u_fx.x * .5 + q.x * 2.)) * .06;
  float n = fbm2(q) * .65 + vnoise(q * 3.1 + 5.) * .35;
  return mix(1., smoothstep(.38, .62, n), u_fx.z);
}
float caustic(vec3 P){
  if (u_fx.w < .01) return 0.;
  vec2 p = P.xz / (u_fx2.w * .09) + P.y / (u_fx2.w * .2);
  float t = u_fx.x * .8;
  vec3 v = voro(vec3(p + vec2(sin(t + p.y), cos(t * .8 + p.x)) * .25, t * .35));
  float c = pow(clamp(1. - (v.y - v.x) * 1.6, 0., 1.), 6.);
  return c * u_fx.w;
}

struct Mat { vec3 alb; float rough; float metal; float sheen; float sss; float coat; float ao; float thin; float emit; };

float g_rim = 1.;      // りんかくの ひかり（じめんでは 0 に する）
float D_GGX(float ndh, float a){ float a2 = a * a; float d = ndh * ndh * (a2 - 1.) + 1.; return a2 / (d * d); }
float V_Sm(float ndv, float ndl, float a){ float k = a * .5 + .02; return .25 / ((ndv * (1. - k) + k) * (ndl * (1. - k) + k)); }

vec3 lit(vec3 P, vec3 N, vec3 V, Mat m, float sh){
  vec3 L = u_sunDir, H = normalize(L + V);
  float ndl = dot(N, L), ndv = max(dot(N, V), .001), ndh = max(dot(N, H), 0.), vdh = max(dot(V, H), 0.);
  float wrap = m.sss * .7;
  float dif = clamp((ndl + wrap) / (1. + wrap), 0., 1.);
  float nl = max(ndl, 0.);
  float shd = mix(sh, 1., m.sss * .2);
  vec3 f0 = mix(vec3(.04), m.alb, m.metal);
  float a = max(m.rough * m.rough, .004);
  vec3 F = f0 + (max(vec3(1. - m.rough * 1.1), f0) - f0) * pow(1. - vdh, 5.);   // ざらざらな めんは すれすれでも ぎらつかない
  vec3 sun = u_sunCol * shd;
  vec3 c = m.alb * (1. - m.metal) * dif * sun;
  c += min(D_GGX(ndh, a) * V_Sm(ndv, nl, a), 60.) * F * nl * sun;
  // クリアコート（ぬれ・ニス）
  float Fc = .04 + .96 * pow(1. - vdh, 5.);
  c += min(D_GGX(ndh, .006) * V_Sm(ndv, nl, .08), 90.) * Fc * nl * sun * m.coat;
  // けば（ぬの・け の ふち の ひかり）
  float fz = pow(1. - ndv, 2.6);
  c += m.sheen * mix(vec3(1.), m.alb, .6) * fz * (u_sunCol * (.25 + .75 * dif) * shd + (u_zen + u_hor) * .35);
  // すける ひかり（うらから）
  float tr = pow(clamp(dot(V, -normalize(L + N * .5)), 0., 1.), 3.) + .25 * clamp(-ndl, 0., 1.);
  vec3 tcol = m.alb * (m.alb + .25) * 1.6;
  c += m.sss * m.thin * tr * tcol * u_sunCol * mix(sh, 1., .6);
  // そらと じめんから の ひかり
  float up = -N.y;
  vec3 hemi = mix(u_gnd, (u_zen + u_hor) * .5, up * .5 + .5);
  c += m.alb * (1. - m.metal) * hemi * m.ao;
  vec3 R = reflect(-V, N);
  vec3 env = skyRefl(R, m.rough);
  vec3 Fe = f0 + (max(vec3(1. - m.rough), f0) - f0) * pow(1. - ndv, 5.);
  float so = clamp(m.ao * 1.3 - .15, 0., 1.);
  c += env * Fe * so * mix(1., .35, m.rough);
  c += skyRefl(R, .03) * (.04 + .96 * pow(1. - ndv, 5.)) * m.coat * so;
  // りんかくの ひかり
  c += g_rim * u_fx2.z * fz * u_sunCol * clamp(dot(-V, L) * .5 + .6, 0., 1.) * mix(sh, 1., .5) * (.4 + .6 * m.ao);
  c += m.alb * m.emit;
  return c;
}

vec3 fogged(vec3 c, vec3 P){
  float b = max(0., -P.z - u_fx3.x * u_fx2.w) / u_fx2.w;
  float f = 1. - exp(-u_fog.a * b);
  return mix(c, u_fog.rgb, f);
}
`;

// ---------------------------------------------------------------- もの（メッシュ）
export const ITEM_VS = COMMON + `
layout(location=0) in vec3 a_pos;
layout(location=1) in vec3 a_nor;
layout(location=2) in float a_mat;
layout(location=3) in vec4 a_col;     // rgb, ao
layout(location=4) in float a_thin;
layout(location=5) in vec4 i_a;       // x, y, z, かいてん
layout(location=6) in vec4 i_b;       // sx, sy, sz, とうめいど
layout(location=7) in vec4 i_c;       // みずぎわ y, タネ, しなり x, ゆれ
layout(location=8) in vec4 i_d;       // あかみ, ぬれ, ひかり, いろ（r + g*256 + b*65536、0 = なし）
uniform vec3 u_qc, u_qh;
uniform float u_ah;
uniform vec4 u_mA[16], u_mB[16], u_mC[16], u_mD[16];
uniform float u_shadowPass;
out vec3 v_P; out vec3 v_N; out vec3 v_mp; out vec4 v_col; out float v_thin;
flat out vec4 v_mA; flat out vec4 v_mB; flat out vec4 v_mC; flat out vec4 v_mD;
out vec4 v_inst;   // alpha, clipY, flush, wet
out float v_ws;
flat out vec4 v_tint;   // rgb いろ, a: ひかり
void main(){
  vec3 m = a_pos * u_qh + u_qc;
  v_mp = m;
  float hh = u_ah > 0. ? m.y / u_ah : 0.;
  // しなり（二次運動）：うえほど おくれて ついてくる
  vec2 l = vec2(m.x * i_b.x, -(m.y - u_ah * .5) * i_b.y);
  l.x += i_c.z * hh * hh * u_ah * abs(i_b.y);
  float wob = i_c.w;
  if (wob != 0.) { float ph = u_fx.x * 5. + i_c.y * 40.; l.x += sin(ph + hh * 3.) * wob * hh * u_ah * abs(i_b.y) * .5; }
  float c = cos(i_a.w), s = sin(i_a.w);
  vec2 r = vec2(l.x * c - l.y * s, l.x * s + l.y * c);
  vec3 P = vec3(i_a.x + r.x, i_a.y + r.y, i_a.z + m.z * i_b.z);
  vec3 n = vec3(a_nor.x / i_b.x, -a_nor.y / i_b.y, a_nor.z / i_b.z);
  n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c);
  v_N = normalize(n);
  v_P = P;
  v_col = a_col; v_thin = a_thin;
  int mi = int(a_mat + .5);
  v_mA = u_mA[mi]; v_mB = u_mB[mi]; v_mC = u_mC[mi]; v_mD = u_mD[mi];
  v_inst = vec4(i_b.w, i_c.x, i_d.x, i_d.y);
  float tp = i_d.w;
  v_tint = vec4(tp > .5 ? vec3(mod(tp, 256.), mod(floor(tp / 256.), 256.), floor(tp / 65536.)) / 255. : vec3(1.), i_d.z);
  v_ws = abs(i_b.y) * (i_b.x * i_b.y < 0. ? -1. : 1.);
  if (u_shadowPass > .5) gl_Position = u_shMat * vec4(P, 1.);
  else gl_Position = u_proj * vec4(P, 1.);
}`;

export const ITEM_FS = COMMON + `
in vec3 v_P; in vec3 v_N; in vec3 v_mp; in vec4 v_col; in float v_thin;
flat in vec4 v_mA; flat in vec4 v_mB; flat in vec4 v_mC; flat in vec4 v_mD;
in vec4 v_inst; in float v_ws;
flat in vec4 v_tint;
uniform float u_pass;        // 0 ふつう 1 すける もの
uniform sampler2D u_scene;   // うしろの けしき（くっせつ よう）
uniform vec2 u_res;
uniform float u_two;         // 1 = りょうめん（うごく メッシュ）
out vec4 o_col;

float patMix(int pat, vec3 p, float ps, float pk, out float glow){
  glow = 0.;
  if (pat == 1) return smoothstep(.35, .65, fbm3(p / ps)) * pk;
  if (pat == 2) return smoothstep(-.08, .08, sin(p.y / ps * PI)) * step(0., pk) ;
  if (pat == 3) { vec3 v = voro(p / ps); return smoothstep(pk * .5, pk * .5 + .1, v.y - v.x) ; }
  if (pat == 4) { float g = fbm2(vec3(p.x * .12, p.y, p.z * .5) / ps * .6); return smoothstep(.2, .8, .5 + .5 * sin((p.y + g * ps * 2.2) / ps * 5.)) * pk + g * .25; }
  if (pat == 5) { vec2 q = p.xy / ps; q.x += floor(q.y) * .5; vec2 f = abs(fract(q) - .5); return smoothstep(.5 - pk * .5, .5 - pk * .25, max(f.x, f.y)); }
  if (pat == 6) { vec3 v = voro(p / ps); return smoothstep(pk, pk - .08, v.x); }
  if (pat == 7) return smoothstep(-pk, pk, (p.y - ps) / 10. + (fbm3(p * .08) - .5) * 2.);
  if (pat == 8) { vec2 q = vec2(p.x + p.y * .6, p.x - p.y * .6) / ps; vec2 f = abs(fract(q) - .5); return smoothstep(.5 - pk * .5, .5, max(f.x, f.y)); }
  if (pat == 9) { vec2 q = p.xy / ps; vec2 f = abs(fract(q) - .5); return smoothstep(.5 - pk * .2, .5, max(f.x, f.y)); }
  if (pat == 10) { vec2 q = p.xy / ps; return (step(.5, fract(q.x)) == step(.5, fract(q.y)) ? 1. : 0.) * pk; }
  if (pat == 11) { float a = atan(p.z, p.x) / (2. * PI) * ps; return step(.5, fract(a)) * pk; }
  if (pat == 12) { vec2 q = p.xy / ps; vec2 f = abs(fract(q) - .5); float w = step(max(f.x, f.y * 1.2), pk * .5); glow = w; return w; }
  if (pat == 13) { vec3 v = voro(p / ps); return smoothstep(.22, .08, v.x) * pk; }
  return 0.;
}
float bumpH(int b, vec3 p, float bs){
  vec3 q = p / bs;
  if (b == 1) return fbm2(q);
  if (b == 2) { vec3 f = vec3(q.x * .22 + q.y * .1, q.y * .9 - q.x * .25, q.z * .9); return vnoise(f * 3.) * .6 + vnoise(f * 7.) * .4; }
  if (b == 3) return (sin(q.x * PI * 2.) * sin(q.y * PI * 2.)) * .35 + .5 + vnoise(q * 4.) * .3;
  if (b == 4) { float n = abs(vnoise(q) - .5) * 2.; float n2 = abs(vnoise(q * 2.3 + 4.) - .5) * 2.; return 1. - min(n, n2 * 1.2); }
  if (b == 5) { vec3 v = voro(q); return 1. - v.x; }
  if (b == 6) return vnoise(vec3(q.x * .05, q.y * 6., q.z * 6.));
  if (b == 7) return fbm3(q);
  if (b == 8) { float g = fbm2(vec3(q.x * .12, q.y, q.z * .5) * .6); return .5 + .5 * sin((q.y + g * 2.2) * 5.); }
  if (b == 9) { vec3 v = voro(q); return smoothstep(.1, .5, v.x); }
  return 0.;
}
vec3 bumpN(vec3 N, vec3 P, float h, float k){
  vec3 dpx = dFdx(P), dpy = dFdy(P); float dhx = dFdx(h), dhy = dFdy(h);
  vec3 r1 = cross(dpy, N), r2 = cross(N, dpx); float det = dot(dpx, r1);
  vec3 g = (r1 * dhx + r2 * dhy) * sign(det);
  return normalize(abs(det) * N - k * g);
}
void main(){
  float alpha = v_inst.x;
  if (v_inst.y < 1e8 && v_P.y > v_inst.y) discard;
  bool glass = v_mD.w > .5, clearShell = v_mD.w > 1.5;
  if (u_pass < .5) { if (glass || alpha < .999) discard; }
  else if (u_pass < 1.5) { if (clearShell || (!glass && alpha >= .999) || (glass && alpha < .999)) discard; }
  else if (!clearShell) discard;
  vec3 N = normalize(v_N);
  float ws = abs(v_ws);
  vec3 V = viewDir(v_P);
  if (u_two > .5) { if (dot(N, V) < 0.) N = -N; }
  else if (gl_FrontFacing != (v_ws > 0.)) N = -N;
  int pat = int(v_mA.a + .5), bump = int(v_mD.x + .5);
  float style = u_fx2.y;
  Mat m;
  vec3 vcol = v_col.rgb * v_tint.rgb;
  vec3 alb = pow(vcol, vec3(2.2));
  float glow;
  float fwm = length(fwidth(v_mp)) + 1e-6;
  if (pat > 0) {
    float k = patMix(pat, v_mp, v_mB.x, v_mB.y, glow);
    float fade = pat == 1 || pat == 4 ? 1. : clamp(v_mB.x / (fwm * 3.) - .3, 0., 1.);
    alb = mix(alb, pow(v_mA.rgb, vec3(2.2)), k * fade);
  }
  m.rough = v_mB.z; m.metal = v_mB.w; m.sheen = v_mC.x; m.sss = v_mC.y; m.coat = v_mC.z; m.emit = v_mC.w;
  m.ao = v_col.a; m.thin = v_thin;
  float bk = v_mD.z;
  if (style > .5 && style < 1.5) { m.rough = max(m.rough, .5); m.metal *= .35; m.coat *= .25; m.sheen += .12; m.sss += .12; alb = mix(vec3(dot(alb, vec3(.3,.5,.2))), alb, 1.08); }
  else if (style > 1.5 && style < 2.5) { m.coat = max(m.coat, .3); m.rough = mix(m.rough, .38, .5); alb = mix(vec3(dot(alb, vec3(.3,.5,.2))), alb, 1.18); bk *= .45; }
  else if (style > 2.5 && style < 3.5) { m.rough = max(m.rough, .7); m.coat *= .3; m.metal *= .5; bk *= 1.2; }
  else if (style > 3.5) { bk *= 1.6; m.rough *= .85; }
  int tx = int(u_tx.x + .5); float ta = u_tx.y;
  float txf = clamp(1. / (fwm * 1.2) - .25, 0., 1.);     // ちいさく うつる ときは よわく
  if (tx == 1) { m.sss = clamp(m.sss * 1.6 + .07 * (1. - m.metal) * ta, 0., 1.); m.thin = clamp(m.thin * 1.4 + .12 * ta * step(.05, m.sss), 0., 1.); }
  else if (tx == 3) {
    float g = fbm2(v_mp * 1.3);
    alb *= 1. - .25 * ta * g * txf; m.rough = mix(m.rough, 1., .5 * ta); m.coat *= 1. - .75 * ta; bk *= 1. + .8 * ta;
    N = bumpN(N, v_P, fbm2(v_mp * .8 + 4.), .42 * ta * ws * txf);
  } else if (tx == 4) {
    if (m.metal < .5 && !glass) {
      float fk = (.05 + .95 * smoothstep(.1, .3, m.sheen)) * ta;        // ぬの・け の そざいほど つよく
      m.sheen = max(m.sheen, .6 * fk); m.rough = max(m.rough, mix(m.rough, .72, fk)); m.coat *= 1. - .7 * fk;
      float f = vnoise(vec3(v_mp.x * 2.6, v_mp.y * .45, v_mp.z * 2.6)) * .6 + vnoise(v_mp * 5.) * .4;
      N = bumpN(N, v_P, f, .9 * fk * ws * txf);
      alb *= 1. - .12 * fk * (1. - f) * txf;
    }
  } else if (tx == 6) {
    float up = clamp(-N.y * .5 + .5, 0., 1.);
    float d = smoothstep(.55, .95, up * .8 + fbm2(v_mp * .13) * .45) * ta;
    alb = mix(alb, vec3(.72, .68, .6) * (.6 + .6 * dot(alb, vec3(.33))), d * .55);
    alb = mix(alb, vec3(dot(alb, vec3(.33))) * 1.05 + .02, .12 * ta);
    m.rough = mix(m.rough, 1., .6 * ta); m.coat *= 1. - .85 * ta; m.metal *= 1. - .5 * d; m.sheen += .22 * ta;
  } else if (tx == 7) {
    if (m.metal > .5) { m.rough *= mix(1., .5, ta); N = bumpN(N, v_P, vnoise(vec3(v_mp.x * .04, v_mp.y * 5., v_mp.z * 5.)), .12 * ta * ws * txf); }
    else m.coat = max(m.coat, .45 * ta * (1. - m.rough));
  } else if (tx == 8) {
    float dirt = fbm3(v_mp * .09 + 3.), cav = 1. - m.ao;
    float k = clamp(smoothstep(.42, .72, dirt) * .55 + cav * 1.3, 0., 1.) * ta;
    alb = mix(alb, alb * vec3(.5, .42, .33) + vec3(.02, .015, .01), k);
    alb = mix(alb, vec3(dot(alb, vec3(.3, .5, .2))), .2 * ta);
    if (m.metal > .5) { float rust = smoothstep(.58, .78, fbm3(v_mp * .17 + 11.) + cav * .6) * ta; alb = mix(alb, vec3(.3, .12, .045), rust); m.metal *= 1. - rust; m.rough = mix(m.rough, .92, rust); }
    m.rough = clamp(m.rough + .22 * k + .08 * ta, 0., 1.); m.coat *= 1. - .8 * ta;
    N = bumpN(N, v_P, dirt, .35 * ta * ws * txf);
  }
  if (bump > 0 && bk > 0.) {
    float fade = clamp(v_mD.y / (fwm * 2.5) - .4, 0., 1.);
    if (fade > 0.) { float h = bumpH(bump, v_mp, v_mD.y); N = bumpN(N, v_P, h, bk * v_mD.y * ws * .35 * fade); }
  }
  if (style > .5 && style < 1.5) { float h = fbm2(v_mp * .35); N = bumpN(N, v_P, h, .9 * ws * clamp(1. / (fwm * 2.) - .3, 0., 1.)); }
  // おこって あかく なる（はだ だけ）
  alb = mix(alb, alb * vec3(1.25, .5, .45), v_inst.z * clamp(m.sss * 2., 0., 1.));
  float wet = clamp(u_fx.y + v_inst.w, 0., 1.);
  alb *= mix(1., .62, wet * (1. - m.metal)); m.rough = mix(m.rough, .1, wet * .85); m.coat = max(m.coat, wet * .7);
  { float df = clamp(1. / (fwm * 1.1) - .55, 0., 1.);     // しずく：おおきく うつる ときだけ
    if (wet > .05 && df > 0. && !glass) { vec3 dv = voro(v_mp * .085); float dr = .16 + .2 * dv.z; N = bumpN(N, v_P, smoothstep(dr, dr * .25, dv.x), 1.1 * wet * ws * df * step(.35, dv.z)); } }
  m.alb = alb;
  float sh = shadowAt(v_P, N, gl_FragCoord.xy) * gobo(v_P);
  vec3 c = lit(v_P, N, V, m, sh);
  c += caustic(v_P) * u_sunCol * alb * .5 * sh;
  float ndv = max(dot(N, V), 0.);
  if (clearShell) {
    // うすい ガラス・とうめいな かべ：うつりこみ と ハイライト だけ を たす
    float F = .04 + .96 * pow(1. - ndv, 4.);
    vec3 R = reflect(-V, N);
    float sd = pow(max(dot(R, u_sunDir), 0.), 500.);
    vec3 add = skyRefl(R, .02) * F * .9 + u_sunCol * sd * 5. * sh + pow(vcol, vec3(2.2)) * .05 * (u_zen + u_hor);
    o_col = vec4(add * alpha, 1.);
    return;
  }
  if (v_mD.w > .5) {
    // ガラス・みず：うしろを ゆがめて うつす
    vec2 uv = gl_FragCoord.xy / u_res;
    float rk = tx == 5 ? 1. + 1.6 * ta : 1.;
    vec2 ro = N.xy * vec2(-1., 1.) * .035 * (1. - ndv * .5) * rk;
    vec4 bk = texture(u_scene, uv + ro);
    if (tx == 5) { bk.r = texture(u_scene, uv + ro * 1.18).r; bk.b = texture(u_scene, uv + ro * .84).b; }
    vec3 back = mix((u_hor * .7 + u_zen * .3 + u_gnd * .4), bk.rgb, bk.a);
    float F = .04 + .96 * pow(1. - ndv, 4.);
    vec3 tint = mix(vec3(1.), alb * 1.6, .55);
    vec3 spec = skyRefl(reflect(-V, N), .02);
    float sd = pow(max(dot(reflect(-V, N), u_sunDir), 0.), 600.);
    c = back * tint * (1. - F) + spec * F + u_sunCol * sd * 6. * sh + c * .12;
    alpha = 1.;
  } else if (alpha < .999) {
    // まほうで すけて いる とき：ふちが すこし こく みえる
    alpha = clamp(alpha * (.75 + .9 * pow(1. - ndv, 2.)), 0., 1.);
  }
  c += glow * m.emit * alb * 3. + alb * v_tint.a * 2.;
  c = fogged(c, v_P);
  o_col = vec4(c, alpha);
}`;

// かげ よう（ふかさ だけ）
export const SHADOW_FS = `#version 300 es
precision highp float;
in vec3 v_P; in vec4 v_inst;
in vec3 v_N; in vec3 v_mp; in vec4 v_col; in float v_thin; in float v_ws;
flat in vec4 v_tint;
flat in vec4 v_mA; flat in vec4 v_mB; flat in vec4 v_mC; flat in vec4 v_mD;
void main(){ if (v_inst.x < .25 || v_mD.w > .5) discard; if (v_inst.y < 1e8 && v_P.y > v_inst.y) discard; }`;

// ---------------------------------------------------------------- じめん と そら
export const FULL_VS = `#version 300 es
precision highp float;
out vec2 v_uv;
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); v_uv = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

export const ENV_FS = COMMON + `
in vec2 v_uv;
uniform vec4 u_cam;     // cam.x, cam.y, 1/z, D（0 = へいこう）
uniform vec4 u_view;    // vw, vh, ox, oy
uniform vec4 u_shear;   // kx, ky, (へいこう の とき)
uniform vec4 u_env;     // x: じめんの しゅるい y: はいけい z: タネ w: かべまでの きょり
uniform vec3 u_gA, u_gB, u_gC;   // じめんの いろ 3つ
uniform vec3 u_bA, u_bB;         // はいけいの いろ
uniform vec4 u_zr;      // zclip: a, b（z_clip = a*Z + b）, スケール S, -
uniform vec4 u_decal;   // ゆかの めじるし: cx, cz, hw, hd
uniform vec4 u_decal2;  // だえん?, こさ, まほうの ふち, かどの まるみ
out vec4 o_col;

// いろいろな おおきさの もようを、うつっている こまかさに あわせて かさねる
float multi(vec2 p, float fw, float lo, float hi, float seed){
  // lo〜hi（メートル）の なみの うち、みえる ものだけ
  float s = 0., wsum = 0.;
  float lam = hi;
  for (int i = 0; i < 9; i++) {
    if (lam < lo) break;
    float vis = smoothstep(2.5, 9., lam / fw);
    if (vis > 0.) { s += vnoise(vec3(p / lam, seed + float(i) * 7.3)) * vis; wsum += vis; }
    lam *= .42;
  }
  return wsum > 0. ? s / wsum : .5;
}
struct G { vec3 alb; float rough; float h; float coat; float sheen; };
G ground(vec2 p, float fw, int kind){
  G g; g.coat = 0.; g.sheen = 0.;
  float S = u_zr.z;
  float big = multi(p, fw, S * 6., S * 4000., u_env.z);           // おおきな むら
  float mid = multi(p + 31.7, fw, S * .12, S * 6., u_env.z + 3.);  // ちゅうくらい
  float fine = multi(p + 77.1, fw, S * .0006, S * .12, u_env.z + 9.); // こまかい つぶ
  if (kind == 1) {
    // しばふ・くさはら
    float blades = multi(vec2(p.x * 3.5, p.y * .7) + 11., fw * 3.5, S * .002, S * .06, 5.);
    vec3 c = mix(u_gA, u_gB, smoothstep(.3, .7, mid));
    c = mix(c, u_gC, smoothstep(.45, .8, big) * .6);
    c *= .75 + .5 * blades;
    g.alb = c; g.rough = .8; g.h = blades * .7 + fine * .3; g.sheen = .04;
  } else if (kind == 2) {
    // き の ゆか・テーブル
    float w = S * .11;                                  // いたの はば
    float row = floor(p.y / w);
    float off = hash12(vec2(row, u_env.z)) * 7.;
    vec2 q = vec2(p.x / (w * 7.) + off, p.y / w);
    float id = hash12(vec2(floor(q.x), row) + u_env.z);
    vec2 f = fract(q);
    float seam = smoothstep(0., .03, min(f.y, 1. - f.y)) * smoothstep(0., .004, min(f.x, 1. - f.x));
    float grain = multi(vec2(p.x * .08 + id * 40., p.y * 1.6), fw * 1.6, S * .0008, S * .03, id * 9.);
    float ring = .5 + .5 * sin((p.y / w + grain * 1.6 + id * 6.) * 34.);
    float vis = smoothstep(1., 3., (w / 12.) / fw);
    vec3 c = mix(u_gA, u_gB, id);
    c = mix(c, u_gC, (ring * .35 + grain * .4) * vis);
    c *= mix(.45, 1., mix(1., seam, smoothstep(.6, 2.5, w * .03 / fw)));
    g.alb = c; g.rough = .42 + grain * .2; g.h = (ring * .3 + grain) * vis * .25 - (1. - seam) * 1.5; g.coat = .35;
  } else if (kind == 3) {
    // すな・つち
    vec3 c = mix(u_gA, u_gB, smoothstep(.25, .75, mid * .6 + big * .4));
    c = mix(c, u_gC, smoothstep(.55, .9, fine) * .5);
    g.alb = c; g.rough = .95; g.h = fine * .6 + mid * .8;
  } else if (kind == 4) {
    // アスファルト・コンクリート
    float sp = multi(p * 3., fw * 3., S * .002, S * .03, 3.);
    vec3 c = mix(u_gA, u_gB, smoothstep(.3, .7, mid * .5 + big * .5));
    c = mix(c, u_gC, smoothstep(.6, .85, sp) * .6);
    float crack = multi(p * .7 + 5., fw * .7, S * .3, S * 5., 8.);
    c *= 1. - .35 * smoothstep(.03, 0., abs(crack - .5)) ;
    g.alb = c; g.rough = .85; g.h = sp * .5 + mid * .3;
  } else if (kind == 5) {
    // ぬの（テーブルクロス・カーペット・フェルト）
    float w = S * .0025;
    float vis = smoothstep(1.5, 4., w / fw);
    float weave = (sin(p.x / w * 6.283) * sin(p.y / w * 6.283)) * .5 + .5;
    vec3 c = mix(u_gA, u_gB, smoothstep(.35, .65, mid) * .5);
    float chk = step(.5, fract(p.x / (S * .12))) == step(.5, fract(p.y / (S * .12))) ? 1. : 0.;
    c = mix(c, u_gC, chk * smoothstep(1., 3., S * .12 / fw) * .55);
    c *= mix(1., .8 + .4 * weave, vis);
    g.alb = c; g.rough = .9; g.h = weave * vis * .6 + fine * .4; g.sheen = .12;
  } else if (kind == 6) {
    // タイル（おふろ・プールサイド）
    float w = S * .15;
    vec2 q = p / w; vec2 f = abs(fract(q) - .5);
    float id = hash12(floor(q) + u_env.z);
    float line = smoothstep(.5, .47, max(f.x, f.y));
    float vis = smoothstep(.8, 2.5, w * .04 / fw);
    vec3 c = mix(u_gA, u_gB, id * .6 + mid * .4);
    c = mix(mix(c, u_gC, .5), c, mix(1., line, vis));
    g.alb = c; g.rough = mix(.62, .44, line); g.h = line * 1.2 * vis; g.coat = .16 * line;
  } else if (kind == 7) {
    // ゆき・こな
    vec3 c = mix(u_gA, u_gB, smoothstep(.3, .7, mid * .5 + big * .5));
    float sp = multi(p * 5., fw * 5., S * .001, S * .01, 3.);
    g.alb = c + u_gC * smoothstep(.72, .9, sp) * .5; g.rough = .9; g.h = mid * 1.2 + fine * .4; g.sheen = .1;
  } else if (kind == 8) {
    // かみ・スタジオの しろい はいけい
    vec3 c = mix(u_gA, u_gB, fine * .5 + mid * .2);
    g.alb = c; g.rough = .95; g.h = fine * .25;
  } else {
    // そうげんと はたけ（とおくから みた だいち）
    vec3 v = voro(vec3(p / (S * 180.), u_env.z));
    float fld = v.z;
    vec3 c = mix(u_gA, u_gB, fld);
    c = mix(c, u_gC, smoothstep(.5, .8, big));
    c *= .8 + .4 * mid;
    c *= mix(.7, 1., smoothstep(.02, .06, v.y - v.x));
    g.alb = c; g.rough = .9; g.h = mid + fine * .3; g.sheen = .03;
  }
  return g;
}

vec3 clouds(vec3 d, vec3 c){
  if (u_fx3.y < .01) return c;
  float up = max(-d.y, .001);
  vec2 q = d.xz / (up + .12) * 1.4 + vec2(u_fx.x * .004, 0.);
  float n = fbm3(vec3(q, u_env.z));
  float cl = smoothstep(1. - u_fx3.y * .62, 1.05 - u_fx3.y * .3, n + .08);
  float sd = max(dot(d, u_sunDir), 0.);
  vec3 lc0 = u_sunCol * (.35 + .5 * pow(sd, 3.)) + u_zen * .9 + u_hor * .6;
  vec3 dark = (u_zen * .6 + u_hor * .6);
  float dens = smoothstep(.0, .6, n - (1. - u_fx3.y * .62));
  return mix(c, mix(lc0, dark, dens * .6), cl * smoothstep(0., .08, -d.y));
}

void main(){
  vec2 px = vec2(v_uv.x * u_view.x, (1. - v_uv.y) * u_view.y);
  vec2 w = (px - u_view.xy * .5 - u_view.zw) * u_cam.z + u_cam.xy;   // z=0 の めんの うえの てん
  float D = u_cam.w;
  vec3 P; bool hit = false; vec3 dir;
  if (D > 0.) {
    vec3 E = u_eye.xyz;
    dir = normalize(vec3(w, 0.) - E);
    if (w.y > E.y + 1e-9 && E.y < 0.) { float s = -E.y / (w.y - E.y); P = vec3(E.x + (w.x - E.x) * s, 0., D * (1. - s)); hit = true; }
  } else {
    dir = -normalize(u_eye.xyz);
    float Z = -w.y / u_shear.y;
    P = vec3(w.x + u_shear.x * Z, 0., Z); hit = true;
  }
  g_rim = 0.;
  int back = int(u_env.y + .5);
  vec3 c; float zc = .9999999;
  // へやの かべ（うしろ）
  float wallZ = -u_env.w;
  bool wall = back == 4 && D > 0. && (!hit || P.z < wallZ);
  if (wall) {
    vec3 E = u_eye.xyz;
    float s = (D - wallZ) / D;
    vec3 Pw = vec3(E.x + (w.x - E.x) * s, E.y + (w.y - E.y) * s, wallZ);
    float S = u_zr.z;
    float hgt = -Pw.y;
    vec3 base = mix(u_bA, u_bB, smoothstep(0., S * 2.4, hgt));
    // はばき と まど の あかり
    float skirt = smoothstep(S * .09, S * .08, hgt);
    base = mix(base, u_bB * .55, skirt);
    vec2 wq = vec2(Pw.x - S * 1.2 * u_sunDir.x, hgt - S * 1.5) / (S * .7);
    float win = smoothstep(1., .82, max(abs(wq.x), abs(wq.y))) * smoothstep(.02, .06, abs(wq.x)) * smoothstep(.02, .06, abs(wq.y + .1));
    Mat m; m.alb = base; m.rough = .9; m.metal = 0.; m.sheen = 0.; m.sss = 0.; m.coat = 0.; m.ao = 1.; m.thin = 0.; m.emit = 0.;
    float aoF = smoothstep(0., S * .5, hgt) * .35 + .65;
    m.ao = aoF;
    c = lit(Pw, vec3(0., 0., 1.), viewDir(Pw), m, 1.);
    c += win * (u_zen + u_hor + u_sunCol * .4) * 1.6;
    c = fogged(c, Pw);
    zc = (u_zr.x * wallZ + u_zr.y) / (1. - wallZ / D);
    hit = false; P = Pw;
    o_col = vec4(c, 1.);
    gl_FragDepth = clamp(zc * .5 + .5, 0., .9999999);
    return;
  }
  if (hit) {
    float fw = max(length(fwidth(P.xz)), 1e-9);
    G g = ground(P.xz, fw, int(u_env.x + .5));
    // でこぼこ
    vec3 N = vec3(0., -1., 0.);
    float hs = clamp(1. / (fw / u_zr.z * 30.), 0., 1.);
    vec2 dh = vec2(dFdx(g.h), dFdy(g.h));
    vec3 dpx = dFdx(P), dpy = dFdy(P);
    vec3 r1 = cross(dpy, N), r2 = cross(N, dpx); float det = dot(dpx, r1);
    vec3 gr = (r1 * dh.x + r2 * dh.y) * sign(det);
    N = normalize(abs(det) * N - gr * fw * 1.6 * hs);
    Mat m; m.alb = g.alb; m.rough = g.rough; m.metal = 0.; m.sheen = g.sheen; m.sss = 0.; m.coat = g.coat; m.ao = 1.; m.thin = 0.; m.emit = 0.;
    int tx = int(u_tx.x + .5); float ta = u_tx.y;
    // ぬれた じめん：ところどころに みずたまり
    float pud = multi(P.xz + 55., fw, u_zr.z * .25, u_zr.z * 3.5, 21.);
    float wet = u_fx.y * mix(.55, 1., smoothstep(.42, .58, pud));
    float pool = smoothstep(.5, .62, pud) * u_fx.y;
    m.alb *= mix(1., .5, wet); m.rough = mix(m.rough, .05, wet); m.coat = max(m.coat, wet);
    N = normalize(mix(N, vec3(0., -1., 0.), pool * .9));
    if (tx == 3) { m.rough = mix(m.rough, 1., .5 * ta); m.coat *= 1. - .7 * ta; N = normalize(N - gr * fw * 1.6 * hs * ta); }
    else if (tx == 6) { float d = smoothstep(.3, .7, multi(P.xz + 9., fw, u_zr.z * .05, u_zr.z * 2., 5.)) * ta; m.alb = mix(m.alb, vec3(.74, .7, .62) * (.5 + .8 * dot(m.alb, vec3(.33))), d * .6 + .15 * ta); m.rough = 1.; m.coat = 0.; m.sheen += .2 * ta; }
    else if (tx == 8) { float st = multi(P.xz + 3., fw, u_zr.z * .08, u_zr.z * 3., 8.); float k = smoothstep(.45, .75, st) * ta; m.alb = mix(m.alb, m.alb * vec3(.5, .45, .36), k * .7); m.alb = mix(m.alb, vec3(dot(m.alb, vec3(.33))), .2 * ta); m.coat *= 1. - .8 * ta; m.rough = clamp(m.rough + .2 * ta, 0., 1.); }
    else if (tx == 4) { m.sheen = max(m.sheen, .2 * ta); }
    else if (tx == 7) { m.coat = max(m.coat, .25 * ta); }
    vec3 V = viewDir(P);
    float sh = shadowAt(P, vec3(0., -1., 0.), gl_FragCoord.xy) * gobo(P);
    float dk = 0., edge = 0.;
    if (u_decal2.y > 0.) {
      vec2 q = (P.xz - u_decal.xy) / u_decal.zw;
      float d;
      if (u_decal2.x > .5) d = (length(q) - 1.) * min(u_decal.z, u_decal.w);
      else { vec2 a = abs(P.xz - u_decal.xy) - u_decal.zw + u_decal2.w; d = length(max(a, 0.)) + min(max(a.x, a.y), 0.) - u_decal2.w; }
      float aa = fw * 1.5;
      dk = smoothstep(aa, -aa, d) * u_decal2.y;
      float lw = max(fw * 2.2, u_fx2.w * .004);
      float ang = atan(q.y, q.x) * 14. + u_fx.x * 1.5;
      edge = smoothstep(lw, lw * .4, abs(d)) * u_decal2.z * (.55 + .45 * step(0., sin(ang * 2.)));
    }
    m.alb *= 1. - dk * .45;
    c = lit(P, N, V, m, sh * (1. - dk * .5));
    c += caustic(P) * u_sunCol * m.alb * .55 * sh;
    c += edge * (vec3(1., .95, .8) * 2.2 + u_sunCol * .4);
    c = fogged(c, P);
    // とおくは そらに とける
    if (D > 0.) {
      float far = clamp((-P.z / D - 60.) / 400., 0., 1.);
      c = mix(c, u_fog.rgb, far * step(.001, u_fog.a + .001));
      zc = (u_zr.x * P.z + u_zr.y) / (1. - P.z / D);
    } else zc = u_zr.x * P.z + u_zr.y;
  } else {
    // そら
    c = skyBase(dir);
    float sd = max(dot(dir, u_sunDir), 0.);
    c += u_sunCol * (pow(sd, 1500.) * 30. + pow(sd, 90.) * .25 + pow(sd, 8.) * .06);
    c = clouds(dir, c);
    if (u_fx3.z > .01) { vec3 q = floor(dir * 260.); float st = step(.9985, hash13(q)); c += st * u_fx3.z * vec3(1., .95, .85) * smoothstep(0., .1, -dir.y); }
    float E = u_eye.y;
    float tu = (w.x - u_eye.x) / D, tv = (E - w.y) / D;   // けしきは かくど で きまる
    if (back == 1 || back == 2 || back == 3 || back == 6) {
      // とおくの やま・もり・まち の かげ
      for (int i = 2; i >= 0; i--) {
        float fi = float(i);
        float sc = back == 3 ? 1.2 : back == 2 ? 6. : 3.;
        float hgt = back == 3 ? .16 : back == 2 ? .06 : .05;
        float x = tu * sc * (1. + fi * .6) + fi * 13.7 + u_env.z;
        float n;
        if (back == 2) { float bx = floor(x * 9.); n = hash12(vec2(bx, fi + 3.)) * .9 * step(.25, hash12(vec2(bx, fi))) + .15; n = n * (.5 + fi * .25); }
        else if (back == 6) { n = fbm2(vec3(x * 6., fi, 1.)) * .7 + vnoise(vec3(x * 40., fi, 2.)) * .3; n = n * .9 + .2; }
        else n = fbm3(vec3(x, fi * 3., 0.)) * (back == 3 ? 1.4 : 1.) + (back == 3 ? fbm2(vec3(x * 7., fi, 5.)) * .12 : 0.);
        float h = hgt * n * (1. - fi * .22) + .002;
        float aa = fwidth(tv) * 1.5;
        float mk = smoothstep(h + aa, h - aa, tv);
        vec3 lc = mix(u_bA, u_bB, fi / 2.);
        if (back == 3) lc = mix(lc, vec3(.92, .95, 1.) * (u_zen + u_hor + u_sunCol * .3), smoothstep(h * .62, h * .8, tv) * step(1.5, 2. - fi));
        lc = mix(lc * (u_zen + u_hor + u_sunCol * .25), u_fog.rgb, clamp(.25 + fi * .22 + u_fog.a * .15, 0., .92));
        c = mix(c, lc, mk);
      }
    }
    if (back == 5) {
      // スタジオ（じめんの いろが そのまま たちあがる）
      vec3 g0 = mix(u_gA, u_gB, .4) * ((u_zen + u_hor) * .5 + u_gnd * .3 + u_sunCol * .25);
      c = mix(g0, g0 * .7, smoothstep(0., .9, tv));
    }
  }
  o_col = vec4(c, 1.);
  gl_FragDepth = clamp(zc * .5 + .5, 0., .9999999);
}`;

// ---------------------------------------------------------------- しあげ
export const POST_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform sampler2D u_blur;     // ぼかした え（ひしゃかいしんど・にじみ）
uniform sampler2D u_depth;
uniform sampler2D u_lens;     // むしめがねの なか
uniform vec4 u_res;           // w, h, 1/w, 1/h
uniform vec4 u_g1;            // ろしゅつ, コントラスト, さいど, いろおんど
uniform vec4 u_g2;            // ビネット, つぶつぶ, いろずれ, ぎょがん
uniform vec4 u_g3;            // かげの いろ rgb, つよさ
uniform vec4 u_g4;            // ハイライトの いろ rgb, つよさ
uniform vec4 u_g5;            // くろの うきあがり, にじみ, まるい しや, じかん
uniform vec4 u_g6;            // スタイル（0 なし 1 ずかん 2 けんびきょう）, かみの つよさ, ゆらぎ(すいちゅう), -
uniform vec4 u_dof;           // ひらき, チルトシフトの つよさ, ピントの y(0..1), D
uniform vec4 u_zr;            // zclip a, b, へいこう, -
uniform vec4 u_lensP;         // x, y, r（px）, つよさ
uniform sampler2D u_shaft;    // ひかりの すじ
uniform vec4 u_shaftC;        // rgb いろ × つよさ
out vec4 o_col;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
float cocAt(vec2 uv){
  float d = texture(u_depth, uv).r * 2. - 1.;
  float Z;
  if (u_zr.z > .5) Z = (d - u_zr.y) / u_zr.x;
  else { float D = u_dof.w; Z = (d - u_zr.y) / (u_zr.x + d / D); }
  Z -= u_zr.w;
  float c = u_zr.z > .5 ? abs(Z) * u_dof.x : u_dof.x * abs(Z) / max(u_dof.w - Z - u_zr.w, u_dof.w * .02);
  c += abs(uv.y - u_dof.z) * u_dof.y;
  return clamp(c, 0., 1.);
}
vec2 warp(vec2 uv){
  vec2 p = uv * 2. - 1.; p.x *= u_res.x / u_res.y;
  float r2 = dot(p, p);
  p *= 1. + u_g2.w * r2 / (1. + abs(u_g2.w) * 1.2);
  p.x /= u_res.x / u_res.y;
  return p * .5 + .5;
}
vec3 sampleScene(vec2 uv){
  float coc = cocAt(uv);
  vec3 a = texture(u_tex, uv).rgb;
  vec4 b = texture(u_blur, uv);
  float k = smoothstep(.02, .22, max(coc, 0.));
  return mix(a, b.rgb, k);
}
void main(){
  vec2 uv = v_uv;
  if (u_g6.z > 0.) uv += vec2(sin(uv.y * 30. + u_g5.w * 2.), cos(uv.x * 26. + u_g5.w * 1.7)) * .0016 * u_g6.z;
  uv = warp(uv);
  vec2 dc = uv - .5;
  vec3 c;
  float ca = u_g2.z * dot(dc, dc) * 4.;
  if (ca > .0002) { c.r = sampleScene(uv + dc * ca).r; c.g = sampleScene(uv).g; c.b = sampleScene(uv - dc * ca).b; }
  else c = sampleScene(uv);
  // にじみ（ブルーム）
  vec3 bl = texture(u_blur, uv).rgb;
  c += max(bl - 1.1, 0.) * u_g5.y;
  if (u_shaftC.a > 0.) {
    // 4ぶんの1 の おおきさで つくった ものを なめらかに ひきのばす
    vec2 tx = u_res.zw * 4.;
    float sh = texture(u_shaft, uv).r * .4 + (texture(u_shaft, uv + tx * vec2(.7, .3)).r + texture(u_shaft, uv + tx * vec2(-.3, .7)).r + texture(u_shaft, uv + tx * vec2(-.7, -.3)).r + texture(u_shaft, uv + tx * vec2(.3, -.7)).r) * .15;
    c += sh * u_shaftC.rgb;
  }
  c *= u_g1.x;
  // いろおんど
  c *= mix(vec3(1.), vec3(1.12, 1., .86), u_g1.w);
  c = aces(c);
  c = pow(c, vec3(1. / 2.2));
  float l = dot(c, vec3(.299, .587, .114));
  // かげと ハイライトの いろづけ
  c = mix(c, c * (1. + (u_g3.rgb - .5)), (1. - smoothstep(0., .55, l)) * u_g3.a);
  c = mix(c, c * (1. + (u_g4.rgb - .5)), smoothstep(.45, 1., l) * u_g4.a);
  c = mix(vec3(l), c, u_g1.z);
  c = (c - .5) * u_g1.y + .5;
  c = c * (1. - u_g5.x) + u_g5.x;
  vec2 q = v_uv - .5; q.x *= u_res.x / u_res.y;
  float r = length(q);
  c *= 1. - u_g2.x * smoothstep(.25, .95, r) ;
  int st = int(u_g6.x + .5);
  if (st == 1) {
    // ずかん：かみの うえに こまかい せんで かげを つける
    float pap = hash12(floor(gl_FragCoord.xy * .5)) * .5 + hash12(floor(gl_FragCoord.xy * .13)) * .5;
    float lum = dot(c, vec3(.3, .59, .11));
    vec2 hp = gl_FragCoord.xy / (u_res.y / 834.);
    float h1 = sin((hp.x + hp.y) * 1.25), h2 = sin((hp.x - hp.y) * 1.25);
    float ink = smoothstep(.0, .5, .55 - lum) * smoothstep(.2, .9, h1 * .5 + .5) * .35 + smoothstep(0., .3, .3 - lum) * smoothstep(.2, .9, h2 * .5 + .5) * .3;
    c = mix(c, c * vec3(.42, .36, .3), ink * u_g6.y);
    c *= 1. - (pap - .5) * .08 * u_g6.y;
    c = mix(c, c * vec3(1.02, .99, .93), u_g6.y);
  }
  if (u_g5.z > 0.) {
    // けんびきょう・のぞきまど の まるい しや
    float e = smoothstep(.5 * u_g5.z, .5 * u_g5.z - .012, r);
    float rim = smoothstep(.5 * u_g5.z - .06, .5 * u_g5.z, r);
    c = mix(c, c * vec3(.75, .8, 1.) + vec3(.02, .03, .05), rim * .35);
    c *= e;
  }
  // むしめがね
  if (u_lensP.w > 0.) {
    vec2 fp = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
    vec2 d = (fp - u_lensP.xy) / u_lensP.z;
    float rr = length(d);
    if (rr < 1.) {
      vec2 luv = vec2(d.x, -d.y) * (.5 + .08 * rr * rr) + .5;
      vec3 lc = texture(u_lens, luv).rgb;
      lc *= 1. - .35 * smoothstep(.75, 1., rr);
      lc += pow(max(0., 1. - length(d - vec2(-.45, -.5)) * 1.6), 3.) * .25;
      c = mix(c, lc, u_lensP.w * smoothstep(1., .985, rr));
    }
  }
  c += (hash12(gl_FragCoord.xy + fract(u_g5.w) * 173.) - .5) * u_g2.y;
  o_col = vec4(c, 1.);
}`;

// ぼかし（えんばん）。はんぶんの かいぞうど で
export const BLUR_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform sampler2D u_depth;
uniform vec4 u_res;      // もとの え の w, h, 1/w, 1/h
uniform vec4 u_dof;
uniform vec4 u_zr;
uniform float u_maxR;    // さいだいの ぼけ（px）
out vec4 o_col;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float cocAt(vec2 uv){
  float d = texture(u_depth, uv).r * 2. - 1.;
  float Z;
  if (u_zr.z > .5) Z = (d - u_zr.y) / u_zr.x;
  else { float D = u_dof.w; Z = (d - u_zr.y) / (u_zr.x + d / D); }
  Z -= u_zr.w;
  float c = u_zr.z > .5 ? abs(Z) * u_dof.x : u_dof.x * abs(Z) / max(u_dof.w - Z - u_zr.w, u_dof.w * .02);
  c += abs(uv.y - u_dof.z) * u_dof.y;
  return clamp(c, 0., 1.);
}
void main(){
  float c0 = cocAt(v_uv);
  float R = max(c0, .12) * u_maxR;
  vec3 sum = vec3(0.); float ws = 0.;
  float a0 = hash12(gl_FragCoord.xy) * 6.2832;
  const int NS = 22;
  for (int i = 0; i < NS; i++) {
    float fi = (float(i) + .5) / float(NS);
    float r = sqrt(fi), a = a0 + float(i) * 2.39996;
    vec2 o = vec2(cos(a), sin(a)) * r * R * u_res.zw;
    vec2 uv = v_uv + o;
    vec3 s = texture(u_tex, uv).rgb;
    float cs = cocAt(uv);
    // ピントの あった ものは、まわりへ にじませない
    float w = mix(smoothstep(0., .1, cs), 1., smoothstep(.0, .25, c0) * 0. + step(c0, cs + .05) * 0.) + .02;
    w *= 1. + dot(s, vec3(.2)) * .6;
    sum += s * w; ws += w;
  }
  o_col = vec4(sum / ws, c0);
}`;

export const COPY_FS = `#version 300 es
precision highp float;
in vec2 v_uv; uniform sampler2D u_tex; out vec4 o_col;
void main(){ o_col = texture(u_tex, v_uv); }`;

// ---------------------------------------------------------------- かたまり（たくさんの なかまを 1まいの えで しきつめる）
export const TILE_VS = COMMON + `
layout(location=0) in vec3 a_pos;
layout(location=1) in vec4 a_uv;    // uv（タイル数）, マスク uv
layout(location=2) in vec4 a_par;   // とうめいど, マスクを つかう?, -, -
uniform float u_shadowPass;
out vec3 v_P; out vec4 v_uv; out vec4 v_par;
void main(){
  v_P = a_pos; v_uv = a_uv; v_par = a_par;
  gl_Position = (u_shadowPass > .5 ? u_shMat : u_proj) * vec4(a_pos, 1.);
}`;
export const TILE_FS = COMMON + `
in vec3 v_P; in vec4 v_uv; in vec4 v_par;
uniform sampler2D u_tile;
uniform sampler2D u_mask;
uniform float u_shadowPass;
uniform vec3 u_avg;
out vec4 o_col;
void main(){
  if (v_par.y > .5 && texture(u_mask, v_uv.zw).r < .5) discard;
  if (u_shadowPass > .5) { o_col = vec4(0.); return; }
  vec4 t = texture(u_tile, v_uv.xy);
  // とても ちいさい ときは へいきんの いろで ぬりつぶす
  vec2 fwv = fwidth(v_uv.xy);
  float tiny = smoothstep(.25, .6, max(fwv.x, fwv.y));
  float a = mix(t.a, 1., tiny);
  if (a < .4) discard;
  vec3 c = mix(t.rgb / max(t.a, .05), u_avg, tiny * .85);
  float sh = shadowAt(v_P, vec3(0., 0., 1.), gl_FragCoord.xy);
  c *= mix(.6, 1., sh);
  c = fogged(c, v_P);
  o_col = vec4(c, v_par.x);
}`;

// ひかりの すじ（たいせきこう）：めから のびる せんの うえで「ひかりが とどいて いるか」を しらべて たしあわせる
export const SHAFT_FS = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec2 v_uv;
uniform sampler2D u_depth;
uniform sampler2DShadow u_shTex;
uniform mat4 u_shMat;
uniform vec3 u_sunDir;
uniform vec4 u_eye;      // xyz: め（w=1）／ へいこうの ときは むき（w=0）
uniform vec4 u_cam;      // cam.x, cam.y, 1/z, D
uniform vec4 u_view;     // vw, vh, ox, oy
uniform vec4 u_zr;       // za, zb, Hv, じかん
uniform vec4 u_p;        // すじの ふとさ, タネ, かげの バイアス, -
out vec4 o_col;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main(){
  vec2 px = vec2(v_uv.x, 1. - v_uv.y) * u_view.xy;
  vec2 w = (px - u_view.xy * .5 - u_view.zw) * u_cam.z + u_cam.xy;
  float D = u_cam.w, Hv = u_zr.z;
  float nd = texture(u_depth, v_uv).r * 2. - 1.;
  vec3 A, B, dirV;
  if (D > 0.) {
    float Z = (nd - u_zr.y) / (u_zr.x + nd / D);
    Z = clamp(Z, -Hv * 5., D * .7);
    vec3 E = u_eye.xyz;
    vec3 d = vec3(w, 0.) - E;
    A = E + d * .4; B = E + d * ((D - Z) / D);
    dirV = normalize(d);
  } else {
    float Z = clamp((nd - u_zr.y) / u_zr.x, -Hv * 5., Hv * 3.);
    vec3 dz = normalize(u_eye.xyz);              // め への むき
    vec3 P0 = vec3(w, 0.);
    float tA = Hv * 2.5, tB = (Z) / dz.z;
    A = P0 + dz * tA; B = P0 + dz * tB;
    dirV = -dz;
  }
  const int N = 20;
  float j = hash12(gl_FragCoord.xy + u_zr.w);
  float acc = 0.;
  float ly = max(-u_sunDir.y, .15);
  for (int i = 0; i < N; i++) {
    float t = (float(i) + j) / float(N);
    vec3 P = mix(A, B, t);
    if (P.y > 0.) continue;
    vec4 sp = u_shMat * vec4(P, 1.);
    vec3 sc = sp.xyz * .5 + .5;
    float lit = 1.;
    if (sc.x > 0. && sc.x < 1. && sc.y > 0. && sc.y < 1. && sc.z > 0. && sc.z < 1.) lit = texture(u_shTex, vec3(sc.xy, sc.z - u_p.z));
    // そらの どこかで ひかりが さえぎられて「すじ」に なる
    // ひかりの「いた」：おくゆき（z）には ほとんど かわらない ので、がめんでは ななめの おびに みえる
    vec2 q = (P.xz + P.y * u_sunDir.xz / ly) / (Hv * u_p.x);
    float beam = smoothstep(.4, .68, vnoise(vec3(q.x * 2.2, q.y * .12, u_p.y + u_zr.w * .02)) * .7 + vnoise(vec3(q.x * 6.3, q.y * .3, u_p.y + 7.)) * .3);
    float hfade = exp(P.y / (Hv * 2.5)) ;        // たかい ところほど うすい（P.y は うえが マイナス）
    acc += lit * (.06 + .94 * beam * beam) * mix(.5, 1., hfade);
  }
  acc /= float(N);
  float g = max(dot(dirV, u_sunDir), 0.);
  float phase = .35 + 1.5 * pow(g, 3.) + .25 * (1. - g);
  o_col = vec4(vec3(acc * phase), 1.);
}`;
