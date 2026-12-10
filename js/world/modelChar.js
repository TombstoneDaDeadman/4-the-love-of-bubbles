// A rigged, animated character loaded from .glb files (for example a Tripo 3D export), wrapped
// so it behaves exactly like a procedural character from character.js:
//   { root, hands, head, update(dt, anim), cheer(), setCarry(key, factory) }
//
// Until the files have loaded (or if they are missing or broken) the procedural stand-in is
// shown, so the game never waits on the download and never breaks without them.
//
// Files (all in models/, all optional except the first):
//   founder.glb          the rigged model, with any animations it already carries
//   founder-idle.glb     one extra file per animation, exported from the same rigged model
//   founder-walk.glb     (the file name says which game animation it is for, whatever the
//   founder-carry.glb     clip inside is called)
//   founder-work.glb
//   founder-reach.glb
//   founder-wave.glb
//   founder-cheer.glb
// Clips inside founder.glb are matched by name instead ("Idle", "Walking", "Wave"...).

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createPoser, bubbleBottle } from './character.js';
import { contactShadow } from './kit.js';

export const MODEL_DIR = 'models/';
const ANIMS = ['idle', 'walk', 'carry', 'work', 'reach', 'wave', 'cheer'];
const MATCH = {
  idle: /idle|stand|breath/i,
  walk: /walk/i,
  carry: /carry|hold/i,
  work: /work|craft|stir|mix|knead|interact|typing|cook/i,
  reach: /reach|grab|pick/i,
  wave: /wave|greet|hello|hi\b/i,
  cheer: /cheer|celebrat|victory|happy|clap|thumb|jump/i,
};
// What to play when the model has no clip for a game animation.
const FALLBACK = { carry: 'walk', work: 'idle', reach: 'work', wave: 'idle' };
const LOOP_ONCE = new Set(['cheer']);

const HEIGHT = 1.68; // metres, same as the procedural characters

// Find the left and right upper-arm bones, whatever the rig calls them
// ("LeftArm", "mixamorig:LeftArm", "L_UpperArm", "UpperArm.L", "upperarm_l"...).
function sideOf(name) {
  const n = name.toLowerCase();
  if (n.includes('left')) return 'L';
  if (n.includes('right')) return 'R';
  const m = name.match(/(?:^|[^a-zA-Z])([LlRr])(?:[^a-zA-Z]|$)/) || name.match(/[a-z]([LR])$/);
  return m ? m[1].toUpperCase() : null;
}
function findUpperArms(model) {
  const found = {};
  model.traverse((n) => {
    if (!n.isBone) return;
    const low = n.name.toLowerCase();
    if (!/arm/.test(low) || /fore|lower|hand|twist|roll|shoulder|clavicle|end/.test(low)) return;
    const side = sideOf(n.name);
    if (!side) return;
    // Prefer an explicit "upper arm"; otherwise the arm bone closest to the spine.
    const prev = found[side];
    const upper = /upper/.test(low);
    if (!prev || (upper && !/upper/.test(prev.name.toLowerCase()))) found[side] = n;
  });
  return found;
}

const cache = new Map(); // name -> Promise<{ scene, clips } | null>
const status = new Map(); // name -> 'loading' | 'ready' | 'missing'

async function tryLoad(loader, url) {
  try {
    const head = await fetch(url, { method: 'HEAD' });
    if (!head.ok) return null;
    return await loader.loadAsync(url);
  } catch (e) {
    console.warn(`[model] could not load ${url}`, e);
    return null;
  }
}

// Pick the clip whose name matches, preferring the shortest name ("Walking" over "WalkJump").
function pick(clips, re) {
  return clips.filter((c) => re.test(c.name)).sort((a, b) => a.name.length - b.name.length)[0] || null;
}

// Keep the character walking on the spot: the game moves her, so drop the horizontal travel
// baked into the root bone (root motion) and keep only the up-and-down bounce.
function stripRootMotion(clip, rootName) {
  for (const track of clip.tracks) {
    if (!track.name.endsWith('.position')) continue;
    const node = track.name.slice(0, -'.position'.length);
    if (node !== rootName) continue;
    const v = track.values, x0 = v[0], z0 = v[2];
    for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
  }
  return clip;
}

export function loadModel(name = 'founder') {
  if (cache.has(name)) return cache.get(name);
  status.set(name, 'loading');
  const p = (async () => {
    const loader = new GLTFLoader();
    const base = await tryLoad(loader, `${MODEL_DIR}${name}.glb`);
    if (!base) { status.set(name, 'missing'); return null; }
    const scene = base.scene;
    let rootBone = null;
    scene.traverse((n) => { if (!rootBone && n.isBone && !(n.parent && n.parent.isBone)) rootBone = n; });
    const clips = {};
    for (const a of ANIMS) { const c = pick(base.animations, MATCH[a]); if (c) clips[a] = c; }
    if (!clips.idle && base.animations.length === 1 && !Object.keys(clips).length) clips.idle = base.animations[0];
    const extra = await Promise.all(ANIMS.map((a) => tryLoad(loader, `${MODEL_DIR}${name}-${a}.glb`)));
    extra.forEach((g, i) => { if (g && g.animations.length) clips[ANIMS[i]] = g.animations[0]; });
    for (const [a, c] of Object.entries(clips)) {
      clips[a] = c.clone(); clips[a].name = a;
      if (rootBone && a !== 'cheer') stripRootMotion(clips[a], rootBone.name);
    }
    scene.traverse((n) => {
      if (n.isMesh) {
        n.castShadow = true; n.receiveShadow = true;
        if (n.isSkinnedMesh) n.frustumCulled = false; // bounds don't follow the animation
      }
    });
    // Normalise: feet on the floor, centred, the same height as everyone else.
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const s = size.y > 0 ? HEIGHT / size.y : 1;
    const centre = box.getCenter(new THREE.Vector3());
    status.set(name, 'ready');
    const rig = !Object.keys(clips).length && findRig(scene);
    console.info(`[model] ${name}: ${rig ? 'no animations in the file; posing its rig with the game\'s animations' : `animations ${Object.keys(clips).join(', ') || 'none'}`}`);
    return { scene, clips, scale: s, offset: new THREE.Vector3(-centre.x * s, -box.min.y * s, -centre.z * s) };
  })();
  cache.set(name, p);
  return p;
}

// ---- Driving a standard humanoid rig with the game's own animation library ------------------
// Tripo (and Mixamo) rigs share bone names: Hips, Spine, Spine1, Neck, Head, LeftArm,
// LeftForeArm, LeftHand, LeftUpLeg, LeftLeg... When a model comes without animations, the
// game poses these bones every frame with the same idle/walk/carry/work/wave/cheer motions the
// built-in characters use, so every action in the game has a matching movement.
const RIG_BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg'];

function findRig(model) {
  const bones = {};
  model.traverse((n) => {
    if (!n.isBone) return;
    for (const b of RIG_BONES) if (!bones[b] && new RegExp(`(^|[^A-Za-z])${b}$|mixamorig:?${b}$`).test(n.name)) bones[b] = n;
  });
  const need = ['Hips', 'Spine', 'Head', 'LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg'];
  return need.every((b) => bones[b]) ? bones : null;
}

function createRigDriver(model, bones, { armSpread = 0, bottle = null } = {}) {
  model.updateMatrixWorld(true);
  const modelInv = new THREE.Quaternion();
  model.getWorldQuaternion(modelInv).invert();
  const rest = {};
  for (const [k, b] of Object.entries(bones)) {
    const pw = new THREE.Quaternion();
    b.parent.getWorldQuaternion(pw);
    pw.premultiply(modelInv); // parent's rest rotation, in model space
    rest[k] = { q0: b.quaternion.clone(), pw, pwInv: pw.clone().invert(), p0: b.position.clone() };
  }
  // Rest direction of each upper arm, to turn it from the T-pose down to the side.
  const dir = (a, b) => {
    const pa = bones[a].getWorldPosition(new THREE.Vector3()), pb = bones[b].getWorldPosition(new THREE.Vector3());
    return pb.sub(pa).applyQuaternion(modelInv).normalize();
  };
  const down = new THREE.Vector3(0, -1, 0);
  const hang = {
    L: new THREE.Quaternion().setFromUnitVectors(dir('RightArm', 'RightForeArm'), down), // game "L" = -X side
    R: new THREE.Quaternion().setFromUnitVectors(dir('LeftArm', 'LeftForeArm'), down),
  };
  const hangInv = { L: hang.L.clone().invert(), R: hang.R.clone().invert() };
  const legHang = {
    L: new THREE.Quaternion().setFromUnitVectors(dir('RightUpLeg', 'RightLeg'), down),
    R: new THREE.Quaternion().setFromUnitVectors(dir('LeftUpLeg', 'LeftLeg'), down),
  };
  const legHangInv = { L: legHang.L.clone().invert(), R: legHang.R.clone().invert() };

  const e = new THREE.Euler(), q = new THREE.Quaternion(), tmp = new THREE.Quaternion();
  // Rotate a bone by R (given in model axes, relative to its parent) on top of its rest pose.
  const set = (k, R) => {
    const r = rest[k]; if (!r) return;
    tmp.copy(r.pwInv).multiply(R).multiply(r.pw);
    bones[k].quaternion.copy(tmp).multiply(r.q0);
  };
  const euler = (x, y, z) => q.setFromEuler(e.set(x, y, z)).clone();
  const baseY = model.position.y;
  const bv = new THREE.Vector3(), hv = new THREE.Vector3(), fv = new THREE.Vector3();

  return function apply(c) {
    // Body bob and lean
    model.position.y = baseY + c.bob * (HEIGHT / 1.74);
    set('Spine', euler(c.lean * 0.5, c.twist * 0.5, 0));
    if (bones.Spine1) set('Spine1', euler(c.lean * 0.5, c.twist * 0.5, 0));
    set('Head', euler(c.headX, c.headY - c.twist * 0.6, 0));
    // Legs: straighten from the rest stance, then swing
    // (a slightly shorter stride: a skinned waist stretches less than the built-in characters' jointed one)
    for (const [side, up, lo, hip, knee] of [['L', 'RightUpLeg', 'RightLeg', c.hipL * 0.7, c.kneeL * 0.85], ['R', 'LeftUpLeg', 'LeftLeg', c.hipR * 0.7, c.kneeR * 0.85]]) {
      set(up, euler(hip, 0, 0).multiply(legHang[side]));
      set(lo, legHangInv[side].clone().multiply(euler(knee, 0, 0)).multiply(legHang[side]));
    }
    // Arms: from the T-pose down to the sides (plus the spread), then the animation
    const s = armSpread;
    set('RightArm', euler(c.shL, 0, -(c.shLz + s)).multiply(hang.L));
    set('RightForeArm', hangInv.L.clone().multiply(euler(c.elL, 0, 0)).multiply(hang.L));
    set('LeftArm', euler(c.shR, 0, -(c.shRz - s)).multiply(hang.R));
    set('LeftForeArm', hangInv.R.clone().multiply(euler(c.elR, 0, c.elRz)).multiply(hang.R));
    // Bubble bottle: stands in the -X hand, along the forearm
    if (bottle && bottle.visible) {
      model.updateMatrixWorld(true);
      bones.RightForeArm.getWorldPosition(fv);
      (bones.RightHand || bones.RightForeArm).getWorldPosition(hv);
      bv.copy(hv).sub(fv).normalize();
      const parent = bottle.parent;
      parent.worldToLocal(hv);
      bottle.position.copy(hv);
      const pq = parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      bottle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bv.applyQuaternion(pq));
      bottle.translateY(-0.02);
    }
  };
}

export function modelStatus(name = 'founder') { return status.get(name) || 'unknown'; }

// opts: { name, fallback: a procedural character to show until the model is ready,
//         yaw: extra turn in radians if the model faces the wrong way, scale: 1 }
// armSpread: radians to swing the upper arms away from the body on top of every animation,
// for auto-rigged models whose arms hug the torso (0.15 is about 9 degrees).
export function createModelCharacter({ name = 'founder', fallback, yaw = 0, scale = 1, armSpread = 0, bottle: withBottle = false } = {}) {
  const root = new THREE.Group();
  root.add(fallback.root);
  // Where carried items sit: in front of the chest, like the procedural characters.
  const hands = new THREE.Group();
  hands.position.set(0, 1.0 * scale, 0.32 * scale);
  root.add(hands);
  const head = new THREE.Group();
  head.position.set(0, 1.55 * scale, 0);
  root.add(head);

  let model = null, mixer = null, actions = {}, current = null, currentAnim = null;
  let carried = null, carriedKey = null, cheerT = 0, dead = false;
  let arms = [], drive = null, poser = null, bottle = null;
  const fwd = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), addQ = new THREE.Quaternion();

  loadModel(name).then((m) => {
    if (!m || dead) return;
    model = cloneSkinned(m.scene);
    const holder = new THREE.Group();
    holder.add(model);
    model.scale.setScalar(m.scale);
    model.position.copy(m.offset);
    holder.rotation.y = yaw;
    holder.scale.setScalar(scale);
    root.remove(fallback.root);
    root.add(holder);
    root.add(contactShadow(0.95 * scale));
    hands.visible = true;
    const rigBones = !Object.keys(m.clips).length && findRig(model);
    if (rigBones) {
      poser = createPoser(withBottle);
      if (withBottle) { bottle = bubbleBottle(); bottle.scale.setScalar(1.25 / m.scale); model.add(bottle); }
      drive = createRigDriver(model, rigBones, { armSpread, bottle });
      return;
    }
    const ua = findUpperArms(model);
    arms = [[ua.L, 1], [ua.R, -1]].filter(([b]) => b).map(([bone, sign]) => ({ bone, sign, saved: bone.quaternion.clone() }));
    if (armSpread && arms.length < 2) console.warn('[model] could not find both upper-arm bones for armSpread');
    mixer = new THREE.AnimationMixer(model);
    for (const [a, clip] of Object.entries(m.clips)) {
      const act = mixer.clipAction(clip);
      if (LOOP_ONCE.has(a)) { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = false; }
      actions[a] = act;
    }
    currentAnim = null;
  });

  // Swing each upper arm outward around the character's forward axis, after the animation.
  function spreadArms() {
    model.updateMatrixWorld(true);
    model.getWorldQuaternion(tmpQ);
    for (const a of arms) {
      a.saved.copy(a.bone.quaternion);
      fwd.set(0, 0, 1).applyQuaternion(tmpQ); // the model's forward, in world space
      a.bone.parent.getWorldQuaternion(addQ);
      fwd.applyQuaternion(addQ.invert()); // ...in the arm's parent space
      addQ.setFromAxisAngle(fwd.normalize(), a.sign * armSpread);
      a.bone.quaternion.premultiply(addQ);
    }
  }

  function resolve(anim) {
    let a = anim;
    for (let i = 0; i < 4 && !actions[a]; i++) a = FALLBACK[a] || 'idle';
    return actions[a] ? a : null;
  }

  function play(anim) {
    const a = resolve(anim);
    if (a === currentAnim) return;
    const next = a ? actions[a] : null;
    if (next) { next.reset(); next.setEffectiveWeight(1); next.play(); }
    if (current && next) current.crossFadeTo(next, 0.25, false);
    else if (current) current.fadeOut(0.25);
    current = next; currentAnim = a;
  }

  return {
    root, hands, head,
    isModel: () => !!model,
    update(dt, anim = 'idle') {
      if (!model) { fallback.update(dt, anim); return; }
      if (drive) {
        if (bottle) bottle.visible = !carried && (anim === 'idle' || anim === 'wave');
        drive(poser.step(dt, anim, !!carried));
        return;
      }
      if (cheerT > 0) {
        cheerT -= dt;
        if (cheerT <= 0) currentAnim = '__'; // return to the normal animation below
      }
      if (cheerT <= 0) play(anim);
      for (const a of arms) a.bone.quaternion.copy(a.saved); // undo last frame's spread
      mixer.update(dt);
      if (armSpread && arms.length) spreadArms();
    },
    cheer() {
      if (!model) { fallback.cheer(); return; }
      if (poser) { poser.cheer(); return; }
      if (!actions.cheer) return;
      currentAnim = null;
      play('cheer');
      cheerT = actions.cheer.getClip().duration;
    },
    setCarry(key, factory) {
      fallback.setCarry(key, factory);
      if (key === carriedKey) return;
      if (carried) hands.remove(carried);
      carried = null; carriedKey = key;
      if (key && factory) { carried = factory(); hands.add(carried); }
      hands.visible = !!model;
    },
    dispose() { dead = true; },
  };
}
