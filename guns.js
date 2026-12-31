// Dono guns yahin code se banti hain (Three.js). Koi 3D model file download nahi hoti.
import * as THREE from './vendor/three.min.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, metalness, roughness, extra) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });

// ghisi hui dhaatu wali baarik texture
function brushed() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const v = 110 + Math.random() * 145 | 0; g.fillStyle = `rgba(${v},${v},${v},.35)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 30, 1);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6);
  return t;
}

let M;
function materials() {
  const rough = brushed();
  M = {
    metal: std(0x6b737f, .85, .48, { roughnessMap:rough }),
    dark:  std(0x31353d, .75, .55, { roughnessMap:rough }),
    steel: std(0x9aa3ad, 1, .38, { roughnessMap:rough }),
    gold:  std(0xe0a53a, 1, .34, { roughnessMap:rough }),
    poly:  std(0x2e3238, .2, .65),
    tan:   std(0x8a7350, .3, .6),
    glove: std(0x25272b, .05, .9),
    pad:   std(0x3b3f45, .2, .65),
    sleeve:std(0x2e3628, 0, 1),
    lens:  std(0x1a3f66, 1, .08, { emissive:0x06182a }),
    dot:   new THREE.MeshBasicMaterial({ color:0xff3b30 })
  };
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
}
function arm(p, wrist, elbow) {
  const a = V(wrist[0], wrist[1], -wrist[2]), b = V(elbow[0], elbow[1], -elbow[2]), d = a.clone().sub(b);
  const g = new THREE.CylinderGeometry(.03, .05, d.length(), 16);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  const m = a.clone().add(b).multiplyScalar(.5);
  p.add(g, M.sleeve, m.x, m.y, -m.z);
  p.add(new THREE.SphereGeometry(.031, 14, 10), M.glove, ...wrist);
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
  for (const x of [-.0155, .0155]) mag.box(.0015, .09, .008, M.steel, x, -.085, .074, .26);
  const bolt = new Part().box(.004, .014, .045, M.steel, .024, .04, .035).pin(.0065, .03, M.gold, -.038, .048, .085).box(.012, .01, .03, M.dark, -.027, .048, .085);

  return { body:b.build(), mag:mag.build(), bolt:bolt.build(), right:gripHand(-.055, -.03), left:supportHand(.235, .01), muzzle:V(0, .034, -.47), eject:V(.035, .045, -.035) };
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

  const mag = new Part().side([[.015,-.018],[.085,-.018],[.082,-.085],[.018,-.082]], .032, M.dark).side([[.012,-.08],[.088,-.083],[.088,-.094],[.012,-.092]], .038, M.gold);
  // bolt: apni dhuri (receiver ke beech) par ghoomta hai
  const bolt = new Part().tube(.009, .09, M.steel, 0, 0, 0).pin(.005, .045, M.steel, .032, -.006, -.02)
    .add(new THREE.SphereGeometry(.012, 16, 12), M.gold, .058, -.012, -.02);

  return { body:b.build(), mag:mag.build(), bolt:bolt.build(), boltAt:V(0, .047, .075), right:gripHand(-.062, -.03), left:supportHand(.2, -.004), muzzle:V(0, .045, -.68), eject:V(.035, .06, -.02) };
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
  const studio = new THREE.Scene(); studio.background = new THREE.Color(0x2a2f38);
  for (const [color, power, x, y, z, s] of [[0xffffff,4,0,4,1,3],[0xffd6a0,3,4,1,2,2],[0x8fbfff,2.5,-4,0,-1,2],[0xffffff,1.5,-1,1,4,2]]) {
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

  // muzzle flash
  const fc = document.createElement('canvas'); fc.width = fc.height = 128;
  const x = fc.getContext('2d'); x.translate(64, 64);
  const glow = x.createRadialGradient(0, 0, 0, 0, 0, 64);
  glow.addColorStop(0, '#fff'); glow.addColorStop(.25, '#ffd873'); glow.addColorStop(1, '#ff6a0000');
  x.fillStyle = glow; x.beginPath();
  for (let i = 0; i < 14; i++) { const a = i * Math.PI / 7, r = i % 2 ? 16 : 46 + (i % 3) * 9; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  x.fill();
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map:new THREE.CanvasTexture(fc), blending:THREE.AdditiveBlending, depthWrite:false }));
  const light = new THREE.PointLight(0xffb347, 0, 1.2);
  rig.add(flash, light);

  // khaali khokhe (shells)
  const shellGeo = new THREE.CylinderGeometry(.0045, .0045, .026, 10);
  const shells = Array.from({ length:8 }, () => { const m = new THREE.Mesh(shellGeo, M.gold); m.visible = false; m.userData = { v:V(0, 0, 0), life:0 }; rig.add(m); return m; });
  let next = 0, W = 1, H = 1, last = 0;

  return {
    resize(w, h) {
      W = w; H = h;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    },
    eject(name) {
      const s = shells[next++ % shells.length];
      s.position.copy(guns[name].eject); s.visible = true; s.userData.life = .6;
      s.userData.v.set(.5 + Math.random() * .25, .55 + Math.random() * .3, .1 * Math.random());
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

      const fresh = sinceShot < .05;
      flash.visible = fresh; light.intensity = fresh ? 1.5 : 0;
      if (fresh) {
        flash.position.copy(g.muzzle); light.position.copy(g.muzzle);
        flash.scale.setScalar((sniper ? .22 : .13) * (.8 + Math.random() * .5)); flash.material.rotation = Math.random() * 6.28;
      }
      for (const s of shells) if (s.visible) {
        const u = s.userData; u.life -= dt; if (u.life <= 0) { s.visible = false; continue; }
        u.v.y -= 2.4 * dt; s.position.addScaledVector(u.v, dt); s.rotation.x += dt * 17; s.rotation.z += dt * 11;
      }
      renderer.render(scene, camera);
    }
  };
}
