import * as THREE from "https://unpkg.com/three@0.166.1/build/three.module.js";

const canvas = document.getElementById("scene");

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x06090f);

const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.01, 100);
camera.position.set(0.05, 0.1, 2.4);
scene.add(camera);

scene.add(new THREE.AmbientLight(0xffffff, 0.55));

const keyLight = new THREE.DirectionalLight(0xffffff, 0.9);
keyLight.position.set(1.1, 1.8, 1.9);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x88aaff, 0.4);
rimLight.position.set(-1.4, 0.6, -1.2);
scene.add(rimLight);

const backdrop = new THREE.Mesh(
  new THREE.PlaneGeometry(7, 7),
  new THREE.MeshBasicMaterial({ color: 0x030409 })
);
backdrop.position.z = -1.8;
scene.add(backdrop);

function createReceiptTexture() {
  const w = 1024;
  const h = 2048;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d");

  ctx.fillStyle = "#f4f4f1";
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const a = Math.random() * 0.05;
    ctx.fillStyle = `rgba(30,30,30,${a})`;
    ctx.fillRect(x, y, 1, 1);
  }

  ctx.fillStyle = "#222";
  ctx.font = "28px monospace";
  ctx.textAlign = "center";
  ctx.fillText("42 Mesh Lane, WebGL City", w / 2, 90);
  ctx.fillText("Tel: (555) 012-1337", w / 2, 132);

  ctx.textAlign = "left";
  ctx.font = "26px monospace";

  const lines = [
    ["Date:", "2026-02-23 14:17"],
    ["Order:", "#00452"],
    ["Cashier:", "NEXUS-BOT"],
    [""],
    ["Vertex Shader", "$4.20"],
    ["Fragment Shader", "$22.30"],
    ["Normal Map", "$12.50"],
    ["UV Unwrap Service", "$9.80"],
    ["Cloth Simulation", "$29.99"],
    [""],
    ["Subtotal", "$78.00"],
    ["Tax (8%)", "$6.24"],
    [""],
    ["TOTAL", "$84.24"]
  ];

  let y = 240;
  for (const row of lines) {
    if (!row[0]) {
      y += 36;
      continue;
    }
    ctx.fillStyle = "#1f1f1f";
    ctx.fillText(row[0], 120, y);
    if (row[1]) {
      ctx.textAlign = "right";
      ctx.fillText(row[1], w - 120, y);
      ctx.textAlign = "left";
    }
    y += 54;
  }

  ctx.strokeStyle = "#2f2f2f";
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    const yy = 450 + i * 230;
    ctx.moveTo(120, yy);
    ctx.bezierCurveTo(300, yy + 8, 700, yy - 8, w - 120, yy);
    ctx.stroke();
  }

  const barcodeY = h - 290;
  for (let x = 140; x < w - 140; x += 6) {
    const barW = Math.random() > 0.5 ? 2 : 4;
    const barH = 28 + Math.random() * 38;
    ctx.fillRect(x, barcodeY, barW, barH);
  }

  ctx.font = "24px monospace";
  ctx.textAlign = "center";
  ctx.fillText("0031 7442 1299 8844", w / 2, h - 190);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const receiptWidth = 0.82;
const receiptHeight = 1.85;
const segX = 26;
const segY = 60;

const receiptGeo = new THREE.PlaneGeometry(receiptWidth, receiptHeight, segX, segY);
const receiptMat = new THREE.MeshStandardMaterial({
  map: createReceiptTexture(),
  roughness: 0.88,
  metalness: 0.02,
  side: THREE.DoubleSide
});

const receipt = new THREE.Mesh(receiptGeo, receiptMat);
receipt.castShadow = false;
receipt.receiveShadow = false;
scene.add(receipt);

const cols = segX + 1;
const rows = segY + 1;
const total = cols * rows;
const gravity = new THREE.Vector3(0, -3.1, 0);
const damping = 0.985;
const stepDt = 1 / 60;
const stepDtSq = stepDt * stepDt;
const solverIterations = 4;

const pos = new Array(total);
const prev = new Array(total);
const acc = new Array(total);
const pin = new Array(total).fill(false);
const pinPos = new Array(total);
const constraints = [];

function idx(x, y) {
  return y * cols + x;
}

for (let y = 0; y < rows; y++) {
  for (let x = 0; x < cols; x++) {
    const i = idx(x, y);
    const px = (x / segX - 0.5) * receiptWidth;
    const py = (0.5 - y / segY) * receiptHeight;
    const pz = 0;
    pos[i] = new THREE.Vector3(px, py, pz);
    prev[i] = pos[i].clone();
    acc[i] = new THREE.Vector3();
    pinPos[i] = pos[i].clone();

    if (y === 0) {
      pin[i] = true;
    }
  }
}

function addConstraint(a, b, stiffness) {
  constraints.push({
    a,
    b,
    rest: pos[a].distanceTo(pos[b]),
    stiffness
  });
}

for (let y = 0; y < rows; y++) {
  for (let x = 0; x < cols; x++) {
    if (x < segX) addConstraint(idx(x, y), idx(x + 1, y), 1.0);
    if (y < segY) addConstraint(idx(x, y), idx(x, y + 1), 1.0);

    if (x < segX && y < segY) {
      addConstraint(idx(x, y), idx(x + 1, y + 1), 0.72);
      addConstraint(idx(x + 1, y), idx(x, y + 1), 0.72);
    }

    if (x < segX - 1) addConstraint(idx(x, y), idx(x + 2, y), 0.35);
    if (y < segY - 1) addConstraint(idx(x, y), idx(x, y + 2), 0.35);
  }
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(10, 10);
let hoverHit = null;
let dragging = false;
let dragIndex = -1;
const dragPlane = new THREE.Plane();
const dragTarget = new THREE.Vector3();
const camNormal = new THREE.Vector3();

function ndcFromPointer(clientX, clientY) {
  pointer.x = (clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(clientY / window.innerHeight) * 2 + 1;
}

function nearestParticleFromUv(uv) {
  const x = Math.round(uv.x * segX);
  const y = Math.round((1 - uv.y) * segY);
  return idx(THREE.MathUtils.clamp(x, 0, segX), THREE.MathUtils.clamp(y, 0, segY));
}

function updateHoverIntersection() {
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObject(receipt, false);
  hoverHit = hits.length ? hits[0] : null;
}

function applyDent(center, strength, radius) {
  const r2 = radius * radius;
  for (let i = 0; i < total; i++) {
    if (pin[i]) continue;
    const d2 = pos[i].distanceToSquared(center);
    if (d2 > r2) continue;
    const t = 1 - d2 / r2;
    pos[i].z -= strength * t * t;
    pos[i].y -= strength * 0.15 * t;
  }
}

function pullToward(center, strength, radius) {
  const r2 = radius * radius;
  for (let i = 0; i < total; i++) {
    if (pin[i]) continue;
    const d2 = pos[i].distanceToSquared(center);
    if (d2 > r2) continue;
    const t = 1 - d2 / r2;
    pos[i].lerp(center, strength * t * t);
  }
}

function onPointerMove(e) {
  ndcFromPointer(e.clientX, e.clientY);
  updateHoverIntersection();
}

function onTouchMove(e) {
  if (!e.touches.length) return;
  const t = e.touches[0];
  ndcFromPointer(t.clientX, t.clientY);
  updateHoverIntersection();
}

function beginDrag() {
  if (!hoverHit) return;
  dragging = true;
  dragIndex = nearestParticleFromUv(hoverHit.uv);

  camera.getWorldDirection(camNormal);
  dragPlane.setFromNormalAndCoplanarPoint(camNormal, hoverHit.point.clone());
}

function endDrag() {
  dragging = false;
  dragIndex = -1;
}

window.addEventListener("mousemove", onPointerMove);
window.addEventListener("pointermove", onPointerMove);
window.addEventListener("touchmove", onTouchMove, { passive: true });

window.addEventListener("pointerdown", () => {
  updateHoverIntersection();
  beginDrag();
});

window.addEventListener("pointerup", endDrag);
window.addEventListener("pointercancel", endDrag);
window.addEventListener("mouseleave", endDrag);

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

function integrate() {
  for (let i = 0; i < total; i++) {
    if (pin[i]) {
      pos[i].copy(pinPos[i]);
      prev[i].copy(pinPos[i]);
      continue;
    }

    acc[i].copy(gravity);

    const velocity = pos[i].clone().sub(prev[i]).multiplyScalar(damping);
    const next = pos[i].clone().add(velocity).addScaledVector(acc[i], stepDtSq);
    prev[i].copy(pos[i]);
    pos[i].copy(next);
  }
}

function solveConstraints() {
  for (let iter = 0; iter < solverIterations; iter++) {
    for (const c of constraints) {
      const p1 = pos[c.a];
      const p2 = pos[c.b];
      const delta = p2.clone().sub(p1);
      const dist = delta.length();
      if (dist === 0) continue;

      const diff = (dist - c.rest) / dist;
      const correction = delta.multiplyScalar(0.5 * c.stiffness * diff);

      if (!pin[c.a]) p1.add(correction);
      if (!pin[c.b]) p2.sub(correction);
    }

    for (let i = 0; i < total; i++) {
      if (pin[i]) {
        pos[i].copy(pinPos[i]);
      }
    }
  }
}

function syncGeometry() {
  const attr = receiptGeo.attributes.position;
  for (let i = 0; i < total; i++) {
    attr.setXYZ(i, pos[i].x, pos[i].y, pos[i].z);
  }
  attr.needsUpdate = true;
  receiptGeo.computeVertexNormals();
}

const tmpWorld = new THREE.Vector3();

function simulate() {
  integrate();

  if (hoverHit && !dragging) {
    tmpWorld.copy(hoverHit.point);
    applyDent(tmpWorld, 0.0038, 0.16);
  }

  if (dragging) {
    raycaster.setFromCamera(pointer, camera);
    if (raycaster.ray.intersectPlane(dragPlane, dragTarget)) {
      if (dragIndex >= 0 && !pin[dragIndex]) {
        pullToward(dragTarget, 0.6, 0.2);
      }
    }
  }

  solveConstraints();
  syncGeometry();
}

function animate() {
  requestAnimationFrame(animate);

  for (let i = 0; i < 2; i++) {
    simulate();
  }

  renderer.render(scene, camera);
}

animate();
