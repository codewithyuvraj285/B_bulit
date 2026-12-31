// Dono guns yahin code se banti hain (Three.js). Koi 3D model file download nahi hoti.
import * as THREE from './vendor/three.min.js?v=7';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, metalness, roughness, extra) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });

// Textures bhi code se: kharonch (metal), daane (polymer), bunai (kapda)
function surface(draw, depth) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently:true }); g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, N, N); draw(g, N);
  const src = g.getImageData(0, 0, N, N).data, n = document.createElement('canvas'); n.width = n.height = N;
  const ng = n.getContext('2d'), out = ng.createImageData(N, N), h = (x, y) => src[(((y + N) % N) * N + (x + N) % N) * 4] / 255;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (h(x - 1, y) - h(x + 1, y)) * depth, dy = (h(x, y + 1) - h(x, y - 1)) * depth, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
    out.data[i] = (dx / l * .5 + .5) * 255; out.data[i + 1] = (dy / l * .5 + .5) * 255; out.data[i + 2] = (1 / l * .5 + .5) * 255; out.data[i + 3] = 255;
  }
  ng.putImageData(out, 0, 0);
  const wrap = (cv) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  return { rough:wrap(c), normal:wrap(n) };
}
const speckle = (g, N, count, lo, hi, w, h, alpha) => {
  for (let i = 0; i < count; i++) { const v = lo + Math.random() * (hi - lo) | 0; g.fillStyle = `rgba(${v},${v},${v},${alpha})`; g.fillRect(Math.random() * N, Math.random() * N, w(), h); }
};

let M;
function materials() {
  const worn = surface((g, N) => { speckle(g, N, 5000, 120, 230, () => 2, 2, .25); speckle(g, N, 260, 60, 255, () => 6 + Math.random() * 40, 1, .45); }, .6);
  const grain = surface((g, N) => speckle(g, N, 9000, 60, 255, () => 2, 2, .7), 1.3);
  const weave = surface((g, N) => { for (let y = 0; y < N; y += 4) for (let x = 0; x < N; x += 4) { g.fillStyle = (x + y) % 8 ? '#d0d0d0' : '#707070'; g.fillRect(x, y, 3, 3); } }, 1.6);
  const skin = (color, metalness, roughness, tex, strength = 1, extra) =>
    std(color, metalness, roughness, { roughnessMap:tex.rough, normalMap:tex.normal, normalScale:new THREE.Vector2(strength, strength), ...extra });
  M = {
    metal: skin(0x646a73, .9, .55, worn, .5),
    dark:  skin(0x2b2e34, .85, .62, worn, .5),
    steel: skin(0xb4bac2, 1, .38, worn, .4),
    gold:  skin(0xd9a044, 1, .4, worn, .4),
    brass: skin(0xc9a052, 1, .35, worn, .3),
    poly:  skin(0x26292e, .15, .85, grain, .7),
    tan:   skin(0x7d6a4a, .25, .8, grain, .5),
    glove: skin(0x222326, .05, 1, weave, .5),
    pad:   skin(0x383b40, .2, .8, grain, .9),
    sleeve:skin(0x39422f, 0, 1, weave, 1),
    black: std(0x050506, .3, .9),
    lens:  std(0x14406e, 1, .04, { emissive:0x071c33 }),
    dot:   new THREE.MeshBasicMaterial({ color:0xff3b30 })
  };
}

// gun par ukera hua naam
function engrave(text, w) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64;
  const g = c.getContext('2d'); g.font = '700 38px Rajdhani, Arial, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = '#d8dde4'; g.fillText(text, 6, 34, 500);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, w / 8), new THREE.MeshStandardMaterial({ map:t, transparent:true, metalness:.6, roughness:.4, polygonOffset:true, polygonOffsetFactor:-2 }));
}
function decal(group, text, w, x, y, u) {
  const m = engrave(text, w); m.position.set(x, y, -u); m.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2; group.add(m); return group;
}

/* ---------- Shapes: u = aage (muzzle ki taraf), y = upar, x = daayen ---------- */
class Part {
  constructor() { this.bins = new Map(); }
  add(geo, mat, x = 0, y = 0, u = 0, rx = 0, ry = 0, rz = 0) {
    geo.applyMatrix4(new THREE.Matrix4().compose(V(x, y, -u), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));
    if (!this.bins.has(mat)) this.bins.set(mat, []);
    this.bins.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
    return this;
  }
  // side se dikhne wala profile, width jitna mota, kinaare gol
  side(pts, width, mat, x = 0, bevel = .004) {
    const s = new THREE.Shape(pts.map(([u, y]) => new THREE.Vector2(u, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth:width - bevel * 2, bevelThickness:bevel, bevelSize:bevel, bevelOffset:-bevel, bevelSegments:2 });
    g.translate(0, 0, -(width - bevel * 2) / 2); g.rotateY(Math.PI / 2);
    return this.add(g, mat, x);
  }
  box(w, h, l, mat, x, y, u, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, l), mat, x, y, u, rx, ry, rz); }
  // nali jaisa gol hissa, aage ki disha mein
  tube(r, len, mat, x, y, u, seg = 24, r2 = r) { const g = new THREE.CylinderGeometry(r2, r, len, seg); g.rotateX(-Math.PI / 2); return this.add(g, mat, x, y, u); }
  pin(r, len, mat, x, y, u) { const g = new THREE.CylinderGeometry(r, r, len, 12); g.rotateZ(Math.PI / 2); return this.add(g, mat, x, y, u); }
  ring(r, t, mat, x, y, u) { return this.add(new THREE.TorusGeometry(r, t, 10, 32), mat, x, y, u); }
  screw(x, y, u, r = .0045) { const s = Math.sign(x); return this.pin(r, .003, M.steel, x, y, u).pin(r * .5, .001, M.black, x + s * .0016, y, u); }
  // gol kinaare wale khaanche (vents)
  slot(x, y, u, len, h = .008) { this.box(.0016, h, len, M.black, x, y, u); for (const d of [-len / 2, len / 2]) this.pin(h / 2, .0016, M.black, x, y, u + d); return this; }
  // ghumane wale knob ke daant
  knurl(r, len, mat, x, y, u, n = 28) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; this.box(.0022, .0022, len, mat, x + Math.cos(a) * r, y + Math.sin(a) * r, u, 0, 0, a + Math.PI / 4); } return this; }
  rail(y, from, to, w = .022) {
    this.box(w * .7, .006, to - from, M.dark, 0, y, (from + to) / 2);
    for (let u = from + .006; u < to; u += .014) this.box(w, .006, .007, M.metal, 0, y + .005, u);
    return this;
  }
  build() {
    const group = new THREE.Group();
    for (const [mat, list] of this.bins) {
      const geo = new THREE.BufferGeometry();
      for (const name of ['position','normal','uv']) {
        const size = list[0].attributes[name].itemSize, all = new Float32Array(list.reduce((n, g) => n + g.attributes[name].array.length, 0));
        let at = 0; for (const g of list) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
        geo.setAttribute(name, new THREE.BufferAttribute(all, size));
      }
      list.forEach((g) => g.dispose());
      const p = geo.attributes.position.array, n = geo.attributes.normal.array, uv = geo.attributes.uv.array;
      for (let i = 0, k = 0; i < p.length; i += 3, k += 2) {
        const ax = Math.abs(n[i]), ay = Math.abs(n[i + 1]), az = Math.abs(n[i + 2]);
        uv[k] = (ax > ay && ax > az ? p[i + 2] : p[i]) * 14; uv[k + 1] = (ay > ax && ay > az ? p[i + 2] : p[i + 1]) * 14;
      }
      group.add(new THREE.Mesh(geo, mat));
    }
    return group;
  }
}

/* ---------- Haath ---------- */
function limb(p, pts, r, mat) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, u]) => V(x, y, -u)));
  p.add(new THREE.TubeGeometry(curve, 14, r, 10), mat);
  for (const q of [pts[0], pts.at(-1)]) p.add(new THREE.SphereGeometry(r, 10, 8), mat, q[0], q[1], q[2]);
  // jod (knuckle) par pakad wala ubhaar
  if (pts.length > 2) for (const q of pts.slice(1, -1)) p.add(new THREE.SphereGeometry(r * 1.14, 10, 8), mat, q[0], q[1], q[2]);
}
function arm(p, wrist, elbow) {
  const a = V(wrist[0], wrist[1], -wrist[2]), b = V(elbow[0], elbow[1], -elbow[2]), d = a.clone().sub(b);
  const g = new THREE.CylinderGeometry(.03, .05, d.length(), 16);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  const m = a.clone().add(b).multiplyScalar(.5);
  p.add(g, M.sleeve, m.x, m.y, -m.z);
  p.add(new THREE.SphereGeometry(.031, 14, 10), M.glove, ...wrist);
  // kalai ka strap aur aasteen ki silvatein
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d);
  for (const [k, r, t, mat] of [[.04, .0305, .0045, M.pad], [.11, .032, .0018, M.glove], [.34, .0366, .0022, M.sleeve], [.58, .0414, .0018, M.sleeve]]) {
    const ring = new THREE.TorusGeometry(r, t, 8, 24), at = a.clone().lerp(b, k);
    ring.applyQuaternion(q); p.add(ring, mat, at.x, at.y, -at.z);
  }
}
// daayan haath pistol grip par
function gripHand(u, y) {
  const p = new Part();
  limb(p, [[.026, y - .005, u - .02], [.028, y - .045, u - .035]], .022, M.glove);
  for (let i = 0; i < 3; i++) limb(p, [[.026, y - .02 - i * .02, u - .012 - i * .006], [.004, y - .024 - i * .02, u + .022 - i * .006], [-.022, y - .024 - i * .02, u + .004 - i * .006]], .0095, i ? M.glove : M.pad);
  limb(p, [[.02, y + .014, u - .025], [.027, y + .02, u + .02], [.024, y + .022, u + .058]], .009, M.glove);       // trigger ungli
  limb(p, [[-.006, y + .006, u - .04], [-.027, y + .008, u - .008], [-.025, y + .002, u + .026]], .011, M.glove);  // angootha
  arm(p, [.028, y - .06, u - .05], [.12, y - .21, u - .25]);
  return p.build();
}
// baayan haath aage sahara deta hai aur reload karta hai
function supportHand(u, y) {
  const p = new Part();
  limb(p, [[-.028, y - .034, u - .03], [-.012, y - .046, u + .025]], .022, M.glove);
  for (let i = 0; i < 4; i++) { const f = u + .04 - i * .024; limb(p, [[-.01, y - .048, f], [.026, y - .033, f + .004], [.034, y + .002, f + .006]], .0095, i % 2 ? M.glove : M.pad); }
  limb(p, [[-.03, y - .028, u - .035], [-.038, y + .006, u - .005], [-.033, y + .018, u + .03]], .011, M.glove);
  arm(p, [-.04, y - .05, u - .055], [-.19, y - .2, u - .24]);
  return p.build();
}

/* ---------- SMG ---------- */
function buildSmg() {
  const b = new Part();
  b.side([[-.12,.005],[-.12,.052],[-.1,.066],[.15,.066],[.17,.05],[.17,.008],[.1,-.004],[-.09,-.004]], .05, M.metal);
  b.side([[-.085,0],[.105,0],[.095,-.03],[.035,-.034],[.02,-.022],[-.085,-.022]], .044, M.dark);      // lower
  b.side([[-.07,-.018],[-.032,-.018],[-.052,-.122],[-.1,-.112]], .036, M.poly);                        // grip
  for (let i = 0; i < 6; i++) b.box(.04, .0035, .032, M.dark, 0, -.04 - i * .012, -.058 - i * .0028, -.18);
  limbGuard(b, -.03, -.022); b.box(.007, .028, .006, M.gold, 0, -.036, -.012, .3);                     // trigger
  b.side([[.168,.006],[.168,.058],[.31,.052],[.325,.038],[.31,.004]], .046, M.poly);                   // handguard
  for (let i = 0; i < 5; i++) for (const x of [-.0235, .0235]) b.box(.003, .012, .016, M.dark, x, .03, .19 + i * .027);
  b.tube(.012, .11, M.dark, 0, .034, .365).tube(.0165, .055, M.steel, 0, .034, .42).tube(.007, .004, M.dark, 0, .034, .449);
  for (let i = 0; i < 3; i++) b.ring(.0167, .0016, M.dark, 0, .034, .405 + i * .014);
  b.rail(.069, -.1, .15).rail(.058, .18, .3, .018);
  b.box(.001, .022, .058, M.dark, .0255, .04, .035);                                                   // ejection port
  for (const x of [-.026, .026]) {
    for (const [u, y] of [[-.1,.014],[.14,.014],[-.02,-.012],[.075,-.012]]) b.pin(.0045, .003, M.steel, x, y, u);
    b.box(.002, .004, .2, M.gold, x, .056, .02);
  }
  b.pin(.009, .006, M.gold, -.027, .004, -.035);
  b.box(.004, .006, .024, M.steel, -.029, .004, -.026).pin(.002, .002, M.dot, -.027, .018, -.035);     // fire selector
  b.pin(.007, .008, M.steel, -.025, -.012, .02);                                                       // mag release
  for (const x of [-.0252, .0252]) {
    b.box(.001, .0015, .25, M.black, x, .022, .02);                                                    // panel line
    for (let i = 0; i < 6; i++) b.box(.0016, .026, .0035, M.black, x, .042, -.108 + i * .008, -.35);   // grip serrations
    for (const u of [-.085, .12]) b.screw(x * 1.01, .012, u);
  }
  for (const x of [-.0238, .0238]) for (let i = 0; i < 3; i++) b.slot(x, .014, .2 + i * .042, .022);
  b.box(.002, .028, .066, M.black, .0245, .04, .035).box(.004, .003, .07, M.metal, .026, .024, .035); // port + dust cover
  b.ring(.009, .0022, M.steel, 0, .02, -.152);                                                         // sling loop
  b.side([[-.118,.062],[-.092,.062],[-.095,.084],[-.112,.084]], .02, M.dark);                          // rear sight
  b.pin(.0042, .022, M.gold, 0, .078, -.103);
  for (let i = 0; i < 4; i++) b.box(.041, .003, .004, M.black, 0, .05 - i * .012, -.152);              // cap ridges
  b.side([[-.15,.012],[-.118,.01],[-.118,.056],[-.15,.05]], .04, M.poly);                               // folded stock cap
  b.pin(.006, .056, M.gold, 0, .03, -.128);
  b.side([[.285,.064],[.305,.064],[.297,.098]], .008, M.dark);                                          // front sight
  // red dot sight
  b.box(.034, .014, .05, M.dark, 0, .08, -.005).ring(.021, .0048, M.dark, 0, .108, .012).ring(.021, .0048, M.metal, 0, .108, -.022);
  for (const x of [-.022, .022]) b.box(.005, .009, .034, M.dark, x, .108, -.005);
  b.pin(.006, .05, M.gold, 0, .083, -.005);
  b.add(new THREE.SphereGeometry(.0022, 8, 6), M.dot, 0, .108, .012);

  const mag = new Part()
    .side([[.028,-.012],[.078,-.012],[.098,-.09],[.122,-.165],[.074,-.18],[.048,-.1]], .03, M.dark)
    .side([[.069,-.175],[.125,-.158],[.131,-.176],[.075,-.194]], .038, M.gold);
  for (const x of [-.0155, .0155]) {
    mag.box(.0015, .09, .008, M.black, x, -.085, .074, .26);                                           // goliyon wali khidki
    for (let i = 0; i < 6; i++) mag.pin(.0038, .002, M.brass, x * 1.04, -.047 - i * .0145, .064 + i * .0038);
    mag.box(.0015, .1, .002, M.steel, x, -.09, .09, .26);
  }
  const bolt = new Part().box(.004, .014, .045, M.steel, .024, .04, .035).pin(.0065, .03, M.gold, -.038, .048, .085).box(.012, .01, .03, M.dark, -.027, .048, .085);

  for (let i = 0; i < 5; i++) bolt.box(.0015, .012, .002, M.black, -.033, .048, .074 + i * .006);
  const body = decal(decal(b.build(), 'B BULLET  MK-9', .1, -.0258, .046, .055), '9x19  SN 0285', .06, -.0232, -.012, .065);
  return { body, mag:mag.build(), bolt:bolt.build(), right:gripHand(-.055, -.03), left:supportHand(.235, .01), muzzle:V(0, .034, -.47), eject:V(.035, .045, -.035) };
}
function limbGuard(p, u, y) {
  limb(p, [[0, y, u - .002], [0, y - .032, u + .008], [0, y - .033, u + .045], [0, y - .008, u + .062]], .0035, M.dark);
}

/* ---------- Sniper ---------- */
function buildSniper() {
  const b = new Part();
  b.side([[-.33,.04],[-.19,.046],[-.11,.028],[.1,.028],[.34,.02],[.34,-.012],[.11,-.022],[-.07,-.022],[-.15,-.035],[-.31,-.085],[-.33,-.078]], .048, M.tan);
  b.side([[-.11,.022],[.13,.022],[.15,.05],[.12,.062],[-.09,.062],[-.11,.048]], .042, M.metal);         // action
  b.side([[-.075,-.018],[-.035,-.018],[-.06,-.118],[-.108,-.108]], .036, M.poly);
  limbGuard(b, -.028, -.022); b.box(.007, .028, .006, M.gold, 0, -.036, -.01, .3);
  b.side([[-.29,.04],[-.19,.046],[-.2,.066],[-.28,.064]], .036, M.poly);                                // cheek rest
  b.side([[-.345,.048],[-.325,.048],[-.325,-.092],[-.345,-.088]], .052, M.poly);
  b.tube(.016, .46, M.dark, 0, .045, .37, 24, .0135);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; b.tube(.0028, .34, M.steel, Math.cos(a) * .0137, .045 + Math.sin(a) * .0137, .36, 8); }
  b.tube(.022, .07, M.metal, 0, .045, .625).tube(.01, .004, M.dark, 0, .045, .662);
  for (let i = 0; i < 3; i++) for (const x of [-.0215, .0215]) b.box(.004, .02, .011, M.dark, x, .045, .608 + i * .018);
  for (let i = 0; i < 6; i++) for (const x of [-.0245, .0245]) b.box(.002, .011, .022, M.dark, x, .006, .14 + i * .032);
  for (const x of [-.017, .017]) b.tube(.0055, .19, M.dark, x, -.026, .25).tube(.009, .02, M.poly, x, -.026, .355);  // bipod
  b.rail(.065, -.08, .12);
  // scope
  for (const u of [-.045, .07]) b.box(.02, .03, .018, M.dark, 0, .083, u).ring(.0205, .005, M.metal, 0, .112, u);
  b.tube(.018, .21, M.dark, 0, .112, .012).tube(.018, .06, M.dark, 0, .112, .145, 28, .031).tube(.031, .04, M.metal, 0, .112, .195)
   .tube(.026, .045, M.dark, 0, .112, -.115, 28, .019).tube(.027, .03, M.metal, 0, .112, -.15);
  b.tube(.028, .002, M.lens, 0, .112, .216).tube(.023, .002, M.lens, 0, .112, -.166);
  b.ring(.031, .0022, M.gold, 0, .112, .212).ring(.027, .002, M.gold, 0, .112, -.163);
  const turret = new THREE.CylinderGeometry(.012, .012, .026, 20);
  b.add(turret, M.metal, 0, .14, .012).pin(.012, .026, M.metal, .028, .112, .012).pin(.0085, .004, M.gold, .042, .112, .012);
  b.add(new THREE.CylinderGeometry(.009, .009, .005, 20), M.gold, 0, .155, .012);
  for (const x of [-.0245, .0245]) b.box(.002, .004, .2, M.gold, x, -.006, -.0);
  b.knurl(.0118, .014, M.dark, 0, .112, .012, 0);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; b.box(.0016, .012, .0016, M.black, Math.cos(a) * .0122, .146, .012 + Math.sin(a) * .0122); }
  b.knurl(.0262, .016, M.poly, 0, .112, -.115, 40).knurl(.019, .012, M.metal, 0, .112, -.075, 32);     // zoom ring
  b.ring(.0185, .0016, M.steel, 0, .112, .1).pin(.002, .004, M.dot, .0185, .112, -.092);
  for (const x of [-.0215, .0215]) { for (const [u, y] of [[-.08,.04],[.09,.04],[-.2,.012],[.27,.004]]) b.screw(x * 1.16, y, u); }
  for (let i = 0; i < 8; i++) b.box(.0495, .002, .004, M.black, 0, .03 - i * .013, -.346);             // butt pad
  for (const x of [-.0245, .0245]) for (let i = 0; i < 7; i++) b.box(.0015, .03, .003, M.black, x, -.045 - i * .001, -.25 + i * .012, -.5);
  b.box(.002, .016, .05, M.black, .0215, .048, .02).ring(.008, .0022, M.steel, 0, -.02, .31);
  b.ring(.0165, .003, M.gold, 0, .045, .59);

  const mag = new Part().side([[.015,-.018],[.085,-.018],[.082,-.085],[.018,-.082]], .032, M.dark).side([[.012,-.08],[.088,-.083],[.088,-.094],[.012,-.092]], .038, M.gold);
  // bolt: apni dhuri (receiver ke beech) par ghoomta hai
  const bolt = new Part().tube(.009, .09, M.steel, 0, 0, 0).pin(.005, .045, M.steel, .032, -.006, -.02)
    .add(new THREE.SphereGeometry(.012, 16, 12), M.gold, .058, -.012, -.02);

  const body = decal(decal(b.build(), 'B BULLET  LONGSHOT', .13, -.0245, .006, .07), '.308 WIN  SN 0285', .075, -.0215, .042, .04);
  return { body, mag:mag.build(), bolt:bolt.build(), boltAt:V(0, .047, .075), right:gripHand(-.062, -.03), left:supportHand(.2, -.004), muzzle:V(0, .045, -.68), eject:V(.035, .06, -.02) };
}

/* ---------- Animation ---------- */
const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const hill = (t, a, b, c, d) => ease(t, a, b) * (1 - ease(t, c, d));     // upar, thahro, wapas
export const DURATION = { smg:{ fire:.14, reload:2.3, draw:.6 }, sniper:{ fire:1.6, reload:2.1, draw:.6 } };

export function createArsenal(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha:true, antialias:true, powerPreference:'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3;
  materials();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .02, 10);

  // chamak ke liye chhota studio environment
  const studio = new THREE.Scene(); studio.background = new THREE.Color(0x22262e);
  for (const [color, power, x, y, z, s] of [[0xffffff,4,0,4,1,3],[0xffd6a0,3,4,1,2,2],[0x8fbfff,2.5,-4,0,-1,2],[0xffffff,1.5,-1,1,4,2],[0xffffff,6,2,2,-2,.8],[0xbfd8ff,5,-3,2,1,.6]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color:new THREE.Color(color).multiplyScalar(power), side:THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m);
  }
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(studio).texture; pmrem.dispose();
  const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(1, 2, 1); scene.add(sun);

  const rig = new THREE.Group(); scene.add(rig);
  const guns = { smg:buildSmg(), sniper:buildSniper() };
  for (const g of Object.values(guns)) {
    g.root = new THREE.Group(); g.root.add(g.body, g.mag, g.bolt, g.right, g.left);
    if (g.boltAt) g.bolt.position.copy(g.boltAt);
    rig.add(g.root);
  }

  // muzzle flash: saamne ka sitara + nali ke saath aag ki lapat
  const paint = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const radial = (g, x, y, r, stops) => { const k = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([p, c]) => k.addColorStop(p, c)); g.fillStyle = k; };
  const starTex = paint(256, 256, (g) => {
    g.translate(128, 128); g.globalCompositeOperation = 'lighter';
    radial(g, 0, 0, 128, [[0,'#fff'],[.18,'#ffe9a8'],[.45,'#ff9b2e99'],[1,'#ff4a0000']]);
    for (let n = 0; n < 2; n++) { g.beginPath(); for (let i = 0; i < 18; i++) { const a = i * Math.PI / 9, r = i % 2 ? 14 + Math.random() * 12 : 55 + Math.random() * 70; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); }
  });
  const jetTex = paint(256, 96, (g) => {
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      const len = 90 + Math.random() * 160, spread = (Math.random() - .5) * 60;
      const k = g.createLinearGradient(0, 0, len, 0); k.addColorStop(0, '#fff6d0'); k.addColorStop(.4, '#ffab3d'); k.addColorStop(1, '#ff500000');
      g.fillStyle = k; g.beginPath(); g.moveTo(0, 38); g.quadraticCurveTo(len * .4, 48 + spread - 18, len, 48 + spread); g.quadraticCurveTo(len * .4, 48 + spread + 18, 0, 58); g.fill();
    }
  });
  const smokeTex = paint(128, 128, (g) => {
    for (let i = 0; i < 14; i++) { const x = 40 + Math.random() * 48, y = 40 + Math.random() * 48; radial(g, x, y, 34, [[0,'#cfd3d855'],[1,'#cfd3d800']]); g.fillRect(0, 0, 128, 128); }
  });
  const add = (map, extra) => ({ map, blending:THREE.AdditiveBlending, depthWrite:false, transparent:true, toneMapped:false, ...extra });
  const flash = new THREE.Sprite(new THREE.SpriteMaterial(add(starTex)));
  const jet = new THREE.Group(), jetGeo = new THREE.PlaneGeometry(1, .38); jetGeo.translate(.5, 0, 0); jetGeo.rotateY(Math.PI / 2);
  const jetMat = new THREE.MeshBasicMaterial(add(jetTex, { side:THREE.DoubleSide }));
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(jetGeo, jetMat); m.rotation.z = i * Math.PI / 3; jet.add(m); }
  const light = new THREE.PointLight(0xffb347, 0, 1.4);
  rig.add(flash, jet, light);

  const pool = (n, make) => { const list = Array.from({ length:n }, () => { const m = make(); m.visible = false; m.userData = { v:V(0, 0, 0), life:0, max:1, size:0 }; rig.add(m); return m; }); let i = 0; return { list, take:() => list[i++ % n] }; };
  const smoke = pool(14, () => new THREE.Sprite(new THREE.SpriteMaterial({ map:smokeTex, depthWrite:false, transparent:true })));
  const sparks = pool(28, () => new THREE.Sprite(new THREE.SpriteMaterial(add(starTex))));
  // khaali khokhe: peetal ka khol, rim ke saath
  const profile = [[0,-.014],[.0052,-.014],[.0052,-.012],[.0043,-.0112],[.0048,-.0102],[.0048,.008],[.0042,.011],[.0042,.014],[.0032,.014],[.0032,.006]].map(([x, y]) => new THREE.Vector2(x, y));
  const shellGeo = new THREE.LatheGeometry(profile, 14);
  const shells = pool(10, () => new THREE.Mesh(shellGeo, M.brass));
  let W = 1, H = 1, last = 0, heat = 0, lastShot = 9, wisp = 0;

  const emit = (p, at, v, life, size) => { const o = p.take(); o.position.copy(at); o.visible = true; o.userData.v.copy(v); o.userData.life = o.userData.max = life; o.userData.size = size; return o; };
  const R = (a = 1) => (Math.random() - .5) * 2 * a;

  return {
    resize(w, h) {
      W = w; H = h;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    },
    eject(name) {
      const g = guns[name], big = name === 'sniper';
      emit(shells, g.eject, V(.45 + Math.random() * .3, .55 + Math.random() * .3, .08 + R(.08)), .7, 0).scale.setScalar(big ? 1.5 : 1);
      heat = Math.min(1, heat + (big ? .8 : .09));
      for (let i = 0; i < (big ? 6 : 2); i++) emit(smoke, g.muzzle, V(R(.05), .03 + R(.04), -(.08 + Math.random() * (big ? .5 : .2))), .5 + Math.random() * .5, big ? .09 : .045);
      for (let i = 0; i < (big ? 14 : 5); i++) emit(sparks, g.muzzle, V(R(.5), R(.4), -(.5 + Math.random() * 1.4)), .07 + Math.random() * .12, .006 + Math.random() * .012);
    },
    // muzzle screen par kahan hai (tracer wahin se nikalta hai)
    muzzle(name) {
      rig.updateMatrixWorld(); const p = guns[name].muzzle.clone().applyMatrix4(rig.matrixWorld).project(camera);
      return { x:(p.x + 1) / 2 * W, y:(1 - p.y) / 2 * H };
    },
    // action: { type:'fire'|'reload'|'draw', t: shuru hone ke baad ke seconds }
    render(name, time, action, sinceShot) {
      const dt = Math.min(.05, time - last); last = time;
      for (const [key, g] of Object.entries(guns)) g.root.visible = key === name;
      const g = guns[name], sniper = name === 'sniper', t = action?.t ?? 9, type = action?.type;
      // gun screen ke neeche-daayen rahe, nali crosshair ki taraf
      const half = Math.tan(camera.fov * Math.PI / 360) * .5;
      rig.position.set(half * camera.aspect * .26, -half * .56, -.52);
      rig.rotation.set(.06, .24, 0);
      rig.position.y += Math.sin(time * 1.7) * .0025; rig.position.x += Math.sin(time * .85) * .0018;

      const kick = sinceShot < .3 ? Math.exp(-sinceShot * (sniper ? 11 : 26)) * (sniper ? 2.4 : 1) : 0;
      rig.position.z += kick * .035; rig.rotation.x += kick * .06;

      g.mag.position.set(0, 0, 0); g.mag.visible = true; g.left.position.set(0, 0, 0);
      let pull = 0, lift = 0;
      if (type === 'draw') { const k = 1 - ease(t, 0, .5); rig.position.y -= k * .25; rig.rotation.x -= k * .9; }
      if (type === 'fire') {
        if (sniper) { lift = hill(t, .7, .85, 1.34, 1.48); pull = hill(t, .88, 1.04, 1.16, 1.34); rig.rotation.z -= hill(t, .6, .85, 1.3, 1.55) * .22; }
        else pull = hill(t, 0, .035, .045, .11);
      }
      if (type === 'reload') {
        const tilt = hill(t, 0, .25, DURATION[name].reload - .35, DURATION[name].reload);
        rig.rotation.z += tilt * .55; rig.rotation.x += tilt * .18; rig.position.x -= tilt * .05; rig.position.y += tilt * .025;
        // magazine: haath use neeche kheenchta hai, naya laata hai, thok deta hai
        const [out, inn] = sniper ? [.5, 1.25] : [.25, .82];
        const drop = hill(t, out, out + .25, inn - .28, inn);
        g.mag.position.set(-drop * .06, -drop * .3, drop * .03);
        g.mag.visible = drop < .97;
        const reach = hill(t, .05, out, inn, inn + .25);
        const to = sniper ? V(.05, -.06, .17) : V(.075, -.09, .17);
        g.left.position.copy(to).multiplyScalar(reach).add(g.mag.position);
        rig.position.y += hill(t, inn - .04, inn + .02, inn + .04, inn + .14) * .014;
        const c = sniper ? 1.7 : 1.55;
        pull = hill(t, c - .08, c + .06, c + .1, c + .2); if (sniper) lift = hill(t, c - .2, c - .08, c + .2, c + .32);
      }
      g.bolt.position.z = (g.boltAt?.z ?? 0) + pull * (sniper ? .075 : .05);
      g.bolt.rotation.z = lift * 1.05;
      if (sniper) g.right.position.set(lift * .02, lift * .07, -.02 * lift + pull * .06);

      const fresh = sinceShot < .055, big = sniper ? 1.8 : 1;
      flash.visible = jet.visible = fresh; light.intensity = fresh ? 2.5 * big : 0;
      if (fresh) {
        flash.position.copy(g.muzzle); light.position.copy(g.muzzle); jet.position.copy(g.muzzle);
        if (sinceShot < lastShot || lastShot > .055) {       // har goli par naya aakar
          flash.scale.setScalar(.2 * big * (.75 + Math.random() * .6)); flash.material.rotation = Math.random() * 6.28;
          jet.rotation.z = Math.random() * 6.28; jet.scale.set(.15 * big, .15 * big, .22 * big * (.7 + Math.random() * .7));
        }
      }
      lastShot = sinceShot;
      // tez firing ke baad nali se dhuan
      heat = Math.max(0, heat - dt * .35); wisp -= dt;
      if (heat > .3 && sinceShot > .15 && wisp <= 0) { wisp = .08; emit(smoke, g.muzzle, V(R(.012), .06, R(.012)), .9, .022).userData.size *= heat + .5; }
      for (const s of shells.list) if (s.visible) {
        const u = s.userData; u.life -= dt; if (u.life <= 0) { s.visible = false; continue; }
        u.v.y -= 2.4 * dt; s.position.addScaledVector(u.v, dt); s.rotation.x += dt * 17; s.rotation.z += dt * 11;
      }
      for (const s of smoke.list) if (s.visible) {
        const u = s.userData; u.life -= dt; if (u.life <= 0) { s.visible = false; continue; }
        const k = u.life / u.max; u.v.multiplyScalar(1 - dt * 3); u.v.y += dt * .07; s.position.addScaledVector(u.v, dt);
        s.scale.setScalar(u.size * (1 + (1 - k) * 3)); s.material.opacity = k * .55;
      }
      for (const s of sparks.list) if (s.visible) {
        const u = s.userData; u.life -= dt; if (u.life <= 0) { s.visible = false; continue; }
        u.v.y -= 1.5 * dt; s.position.addScaledVector(u.v, dt); s.scale.setScalar(u.size * (u.life / u.max + .3));
      }
      renderer.render(scene, camera);
    }
  };
}
