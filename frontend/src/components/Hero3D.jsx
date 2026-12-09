import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

// A 3D hand-landmark constellation: 21 joints and the bones between them, a drifting
// particle field and orbit rings. The fingers curl and wave over time, the whole scene
// turns slowly and follows the pointer. It is decoration only; it does not read the camera.

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

// Where each finger starts, which way it leans and how long each bone is.
const FINGERS = [
  { base: [-0.85, -1.05, 0.1], phi: 0.95, lens: [0.62, 0.5, 0.42], idx: 1, phase: 0.0 },   // thumb 1..4
  { base: [-0.62, -0.25, 0], phi: 0.14, lens: [0.7, 0.5, 0.42], idx: 5, phase: 0.5 },      // index 5..8
  { base: [-0.2, -0.15, 0], phi: 0.02, lens: [0.78, 0.55, 0.45], idx: 9, phase: 1.0 },     // middle
  { base: [0.22, -0.25, 0], phi: -0.1, lens: [0.7, 0.5, 0.42], idx: 13, phase: 1.5 },      // ring
  { base: [0.62, -0.5, 0], phi: -0.26, lens: [0.55, 0.4, 0.34], idx: 17, phase: 2.0 },     // pinky
];

function cssColor(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const parts = (v || fallback).split(/\s+/).map(Number);
  return new THREE.Color(parts[0] / 255, parts[1] / 255, parts[2] / 255);
}

function handPoints(t, out, amp = 0) {
  out[0].set(0, -1.6, 0);
  for (const f of FINGERS) {
    const base = new THREE.Vector3(...f.base);
    out[f.idx].copy(base);
    let curl = 0;
    let p = base.clone();
    for (let k = 0; k < 3; k++) {
      curl += 0.18 + (0.3 + amp * 0.35) * (0.5 + 0.5 * Math.sin(t * (1.5 + amp * 3) + f.phase + k * 0.45));
      const c = Math.cos(curl), s = Math.sin(curl);
      p = p.clone().add(new THREE.Vector3(-Math.sin(f.phi) * c, Math.cos(f.phi) * c, s).multiplyScalar(f.lens[k]));
      out[f.idx + 1 + k].copy(p);
    }
  }
}

function webglOk() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function Hero3D({ fallback }) {
  const wrap = useRef(null);
  const [ok] = useState(webglOk);

  useEffect(() => {
    if (!ok || !wrap.current) return undefined;
    const host = wrap.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("reduce-motion");

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block;touch-action:pan-y;user-select:none";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
    camera.position.set(0, 0, 6.1);
    const root = new THREE.Group();
    scene.add(root);

    const pts = Array.from({ length: 21 }, () => new THREE.Vector3());
    handPoints(0, pts);

    // Joints
    const jointGeo = new THREE.SphereGeometry(0.075, 20, 20);
    const jointMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const joints = new THREE.InstancedMesh(jointGeo, jointMat, 21);
    root.add(joints);
    // Bones
    const boneGeo = new THREE.BufferGeometry();
    boneGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BONES.length * 6), 3));
    const boneMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    root.add(new THREE.LineSegments(boneGeo, boneMat));
    // Palm glow
    const palmMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false });
    const palmGeo = new THREE.BufferGeometry();
    palmGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6 * 3 * 3), 3));
    root.add(new THREE.Mesh(palmGeo, palmMat));
    const PALM = [[0, 1, 5], [0, 5, 9], [0, 9, 13], [0, 13, 17], [5, 9, 13], [5, 13, 17]];

    // Orbit rings
    const rings = [];
    [2.6, 3.2, 3.8].forEach((r, i) => {
      const g = new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 129 }, (_, k) => new THREE.Vector3(Math.cos((k / 128) * Math.PI * 2) * r, Math.sin((k / 128) * Math.PI * 2) * r, 0)),
      );
      const m = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 - i * 0.07 });
      const ring = new THREE.Line(g, m);
      ring.rotation.set(1.1 + i * 0.5, i * 0.7, i * 0.3);
      rings.push(ring);
      root.add(ring);
    });

    // Drifting particles
    const N = 420;
    const pPos = new Float32Array(N * 3);
    const seeds = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const r = 2.4 + Math.random() * 2.4, a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1);
      seeds.set([r, a, b], i * 3);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({ size: 0.045, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff });
    const particles = new THREE.Points(pGeo, pMat);
    root.add(particles);

    function applyTheme() {
      const a = cssColor("--accent", "53 214 245");
      const b = cssColor("--accent-2", "146 117 255");
      const c = cssColor("--accent-3", "32 201 151");
      boneMat.color.copy(a);
      palmMat.color.copy(b);
      pMat.color.copy(c);
      rings[0].material.color.copy(a); rings[1].material.color.copy(b); rings[2].material.color.copy(c);
      for (let i = 0; i < 21; i++) joints.setColorAt(i, i % 4 === 0 ? b : a);
      if (joints.instanceColor) joints.instanceColor.needsUpdate = true;
    }
    applyTheme();
    const mo = new MutationObserver(applyTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });

    const m4 = new THREE.Matrix4();
    function frame(t) {
      handPoints(t, pts, pulse);
      pts.forEach((p, i) => { m4.setPosition(p); joints.setMatrixAt(i, m4); });
      joints.instanceMatrix.needsUpdate = true;
      const bp = boneGeo.attributes.position;
      BONES.forEach(([i, j], k) => { bp.setXYZ(k * 2, pts[i].x, pts[i].y, pts[i].z); bp.setXYZ(k * 2 + 1, pts[j].x, pts[j].y, pts[j].z); });
      bp.needsUpdate = true;
      const pp = palmGeo.attributes.position;
      PALM.forEach((tri, k) => tri.forEach((idx, v) => pp.setXYZ(k * 3 + v, pts[idx].x, pts[idx].y, pts[idx].z)));
      pp.needsUpdate = true;
      rings.forEach((r, i) => { r.rotation.z = t * (0.18 + i * 0.07) * (i % 2 ? -1 : 1); });
      const arr = pGeo.attributes.position.array;
      for (let i = 0; i < N; i++) {
        const r = seeds[i * 3], a = seeds[i * 3 + 1] + t * 0.08 * (1 + (i % 3) * 0.4), b = seeds[i * 3 + 2];
        arr[i * 3] = r * Math.sin(b) * Math.cos(a);
        arr[i * 3 + 1] = r * Math.cos(b) + Math.sin(t * 0.6 + i) * 0.05;
        arr[i * 3 + 2] = r * Math.sin(b) * Math.sin(a);
      }
      pGeo.attributes.position.needsUpdate = true;
    }

    // Drag to turn the scene, click to make the hand wave.
    const drag = { active: false, id: -1, lastX: 0, lastY: 0, ry: 0, rx: 0, vy: 0, moved: 0 };
    host.style.cursor = "grab";
    function onDown(e) {
      drag.active = true; drag.id = e.pointerId; drag.lastX = e.clientX; drag.lastY = e.clientY; drag.moved = 0; drag.vy = 0;
      host.setPointerCapture?.(e.pointerId);
      host.style.cursor = "grabbing";
    }
    function onDrag(e) {
      if (!drag.active || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.lastX, dy = e.clientY - drag.lastY;
      drag.lastX = e.clientX; drag.lastY = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.ry += dx * 0.011; drag.vy = dx * 0.011;
      drag.rx = Math.max(-0.9, Math.min(0.9, drag.rx + dy * 0.008));
    }
    function onUp(e) {
      if (!drag.active) return;
      drag.active = false;
      host.style.cursor = "grab";
      if (drag.moved < 6) pulse = 1; // a click, not a drag
    }
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onDrag);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onUp);
    let pulse = 0;

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    function onMove(e) {
      const r = host.getBoundingClientRect();
      pointer.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      pointer.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    }
    window.addEventListener("pointermove", onMove, { passive: true });

    function resize() {
      const w = host.clientWidth || 400, h = host.clientHeight || 400;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.01 });
    io.observe(host);

    let raf = 0;
    const clock = new THREE.Clock();
    function loop() {
      raf = requestAnimationFrame(loop);
      if (!visible || document.hidden) return;
      const t = clock.getElapsedTime();
      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;
      pulse *= 0.965;
      if (!drag.active) { drag.ry += drag.vy; drag.vy *= 0.94; drag.rx *= 0.97; }
      frame(t);
      const sy = Math.min(window.scrollY, 1400);
      const follow = drag.active ? 0 : 1;
      root.rotation.y = Math.sin(t * 0.35) * 0.5 * follow + pointer.x * 0.55 * follow + drag.ry + sy * 0.0018;
      root.rotation.x = pointer.y * 0.3 * follow - 0.08 + drag.rx;
      root.position.y = Math.sin(t * 0.9) * 0.06 + sy * 0.0012;
      const sc = 1 + pulse * 0.14 - sy * 0.00012;
      root.scale.setScalar(sc);
      rings.forEach((r) => r.scale.setScalar(1 + pulse * 0.3));
      renderer.render(scene, camera);
    }
    if (reduce) { frame(0.6); renderer.render(scene, camera); } else loop();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerdown", onDown); host.removeEventListener("pointermove", onDrag);
      host.removeEventListener("pointerup", onUp); host.removeEventListener("pointercancel", onUp);
      ro.disconnect(); io.disconnect(); mo.disconnect();
      scene.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [ok]);

  if (!ok) return fallback;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[520px]" aria-hidden="true">
      <div className="absolute inset-8 rounded-full bg-gradient-to-br from-cyanx/20 via-violetx/15 to-emeraldx/15 blur-3xl" />
      <div ref={wrap} className="absolute inset-0" />
    </div>
  );
}
