import * as THREE from "three";

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 30, 70);

const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.1, 120);
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const sun = new THREE.DirectionalLight(0xfff3d0, 2.2);
sun.position.set(-20, 30, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
scene.add(sun);
const skyLight = new THREE.HemisphereLight(0xe8f5ff, 0x59613a, 1.7);
scene.add(skyLight);

function pixelTexture(base, speckles) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 16, 16);
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = speckles[Math.floor(Math.random() * speckles.length)];
    ctx.fillRect(Math.floor(Math.random() * 16), Math.floor(Math.random() * 16), 1, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  return new THREE.MeshLambertMaterial({ map: texture });
}

const mats = {
  grass: [
    pixelTexture("#80502d", ["#704326", "#966239"]),
    pixelTexture("#80502d", ["#704326", "#966239"]),
    pixelTexture("#62a744", ["#4c9137", "#7bbd4e"]),
    pixelTexture("#80502d", ["#704326", "#966239"]),
    pixelTexture("#80502d", ["#704326", "#966239", "#62a744"]),
    pixelTexture("#80502d", ["#704326", "#966239", "#62a744"])
  ],
  dirt: pixelTexture("#80502d", ["#704326", "#966239", "#754a2a"]),
  stone: pixelTexture("#858585", ["#707070", "#999999", "#777777"]),
  wood: pixelTexture("#80552c", ["#684321", "#996b39", "#714923"]),
  leaves: pixelTexture("#397d35", ["#28652b", "#4d963e", "#347331"]),
  sand: pixelTexture("#d9c27a", ["#c9b268", "#ead48d", "#d0b970"])
};

const blockTypes = ["grass", "dirt", "stone", "wood", "leaves", "sand"];
const swatches = ["#62a744", "#80502d", "#858585", "#80552c", "#397d35", "#d9c27a"];
const geometry = new THREE.BoxGeometry(1, 1, 1);
const blocks = new Map();
const blockKey = (x, y, z) => `${x},${y},${z}`;

function addBlock(x, y, z, type = "dirt") {
  const id = blockKey(x, y, z);
  if (blocks.has(id)) return;
  const mesh = new THREE.Mesh(geometry, mats[type] || mats.dirt);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.type = type;
  scene.add(mesh);
  blocks.set(id, mesh);
}

function removeBlock(x, y, z) {
  const id = blockKey(x, y, z);
  const mesh = blocks.get(id);
  if (!mesh) return;
  scene.remove(mesh);
  blocks.delete(id);
}

function terrainHeight(x, z) {
  return Math.floor(2 + Math.sin(x * 0.20) * 1.5 + Math.cos(z * 0.17) * 1.3 + Math.sin((x + z) * 0.11));
}

for (let x = -24; x <= 24; x++) {
  for (let z = -24; z <= 24; z++) {
    const top = terrainHeight(x, z);
    for (let y = -3; y <= top; y++) {
      let type = y === top ? "grass" : y < top - 2 ? "stone" : "dirt";
      if (top <= 1 && y === top) type = "sand";
      addBlock(x, y, z, type);
    }
  }
}

function makeTree(x, z) {
  const ground = terrainHeight(x, z);
  for (let y = 1; y <= 4; y++) addBlock(x, ground + y, z, "wood");
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dy = 3; dy <= 5; dy++) {
        if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy - 4) < 5) {
          addBlock(x + dx, ground + dy, z + dz, "leaves");
        }
      }
    }
  }
}

for (let x = -20; x <= 20; x += 6) {
  for (let z = -20; z <= 20; z += 7) {
    if ((Math.abs(x * 13 + z * 7) % 5) === 0) makeTree(x, z);
  }
}

const waterMaterial = new THREE.MeshLambertMaterial({ color: 0x3b82d8, transparent: true, opacity: 0.72 });
for (let x = -24; x <= 24; x++) {
  for (let z = -24; z <= 24; z++) {
    if (terrainHeight(x, z) < 1) {
      const water = new THREE.Mesh(geometry, waterMaterial);
      water.position.set(x, 1.35, z);
      water.scale.set(1, 0.7, 1);
      scene.add(water);
    }
  }
}

const player = {
  x: 0, z: 5, feetY: 7, height: 1.8, radius: 0.32,
  velocityY: 0, onGround: false
};
let yaw = 0;
let pitch = 0;
const keys = new Set();

function updateCamera() {
  camera.rotation.order = "YXZ";
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;
  camera.position.set(player.x, player.feetY + 1.6, player.z);
}

function collidesAt(x, feetY, z) {
  const minX = Math.floor(x - player.radius + 0.5);
  const maxX = Math.floor(x + player.radius + 0.5);
  const minY = Math.floor(feetY + 0.5);
  const maxY = Math.floor(feetY + player.height - 0.001 + 0.5);
  const minZ = Math.floor(z - player.radius + 0.5);
  const maxZ = Math.floor(z + player.radius + 0.5);
  for (let bx = minX; bx <= maxX; bx++) {
    for (let by = minY; by <= maxY; by++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        if (blocks.has(blockKey(bx, by, bz))) return true;
      }
    }
  }
  return false;
}

function move(dx, dy, dz) {
  if (!collidesAt(player.x + dx, player.feetY, player.z)) player.x += dx;
  if (!collidesAt(player.x, player.feetY, player.z + dz)) player.z += dz;
  const nextY = player.feetY + dy;
  if (!collidesAt(player.x, nextY, player.z)) {
    player.feetY = nextY;
    player.onGround = false;
  } else {
    if (dy < 0) player.onGround = true;
    player.velocityY = 0;
  }
}

const inventory = JSON.parse(localStorage.getItem("voxel-inventory") || "{}") || {};
for (const type of blockTypes) if (!inventory[type]) inventory[type] = type === "grass" ? 40 : 20;
let selected = 0;

const hotbar = document.querySelector("#hotbar");
for (let i = 0; i < blockTypes.length; i++) {
  const slot = document.createElement("div");
  slot.className = "slot";
  slot.innerHTML = `<span class="number">${i + 1}</span><div class="swatch" style="background:${swatches[i]}"></div><span class="count"></span>`;
  hotbar.appendChild(slot);
}

function saveInventory() {
  localStorage.setItem("voxel-inventory", JSON.stringify(inventory));
}

function updateHotbar() {
  [...hotbar.children].forEach((slot, i) => {
    slot.classList.toggle("selected", i === selected);
    slot.querySelector(".count").textContent = inventory[blockTypes[i]];
  });
}
function selectBlock(i) {
  selected = (i + blockTypes.length) % blockTypes.length;
  updateHotbar();
}
selectBlock(0);

const outline = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.03, 1.03, 1.03)),
  new THREE.LineBasicMaterial({ color: 0xffffff })
);
outline.visible = false;
scene.add(outline);

const raycaster = new THREE.Raycaster();
raycaster.far = 6;
function getTarget() {
  raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);
  return raycaster.intersectObjects([...blocks.values()], false)[0] || null;
}

function editBlock(button) {
  const hit = getTarget();
  if (!hit) return;
  const pos = hit.object.position;
  if (button === 0) {
    const type = hit.object.userData.type;
    removeBlock(pos.x, pos.y, pos.z);
    inventory[type] = (inventory[type] || 0) + 1;
    saveInventory();
    updateHotbar();
    return;
  }
  const type = blockTypes[selected];
  if ((inventory[type] || 0) <= 0) return;
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).round();
  const x = pos.x + normal.x, y = pos.y + normal.y, z = pos.z + normal.z;
  if (Math.abs(player.x - x) < player.radius + 0.5 && Math.abs(player.z - z) < player.radius + 0.5 && player.feetY < y + 0.5 && player.feetY + player.height > y - 0.5) return;
  addBlock(x, y, z, type);
  inventory[type]--;
  saveInventory();
  updateHotbar();
}

renderer.domElement.addEventListener("contextmenu", e => e.preventEvent?.());
renderer.domElement.addEventListener("contextmenu", e => e.preventDefault());
renderer.domElement.addEventListener("mousedown", e => {
  if (document.pointerLockElement !== renderer.domElement) return renderer.domElement.requestPointerLock();
  if (e.button === 0 || e.button === 2) editBlock(e.button);
});

document.addEventListener("keydown", e => {
  if (document.querySelector("#chat").classList.contains("open")) return;
  keys.add(e.code);
  if (e.code === "Space") e.preventDefault();
  if (/Digit[1-6]/.test(e.code)) selectBlock(Number(e.code.slice(-1)) - 1);
  if (e.code === "KeyT") openChat();
});
document.addEventListener("keyup", e => keys.delete(e.code));
document.addEventListener("pointerlockchange", () => { if (!document.pointerLockElement) keys.clear(); });
document.addEventListener("mousemove", e => {
  if (document.pointerLockElement !== renderer.domElement) return;
  yaw -= e.movementX * 0.002;
  pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.002, -1.55, 1.55);
});
window.addEventListener("wheel", e => selectBlock(selected + (e.deltaY > 0 ? 1 : -1)));

const chat = document.querySelector("#chat");
const chatInput = document.querySelector("#chatInput");
const messages = document.querySelector("#messages");
function openChat() {
  chat.classList.add("open");
  chatInput.focus();
  if (document.pointerLockElement) document.exitPointerLock();
}
chatInput.addEventListener("keydown", e => {
  if (e.code === "Enter" && chatInput.value.trim()) {
    socket?.send(JSON.stringify({ type: "chat", text: chatInput.value.trim() }));
    chatInput.value = "";
  }
  if (e.code === "Escape") chat.classList.remove("open");
});

function addMessage(text) {
  const line = document.createElement("div");
  line.textContent = text;
  messages.appendChild(line);
  while (messages.children.length > 8) messages.firstChild.remove();
}

const mobs = [];
function addMob(x, z, hostile = false) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.9, 0.45), new THREE.MeshLambertMaterial({ color: hostile ? 0x9d3030 : 0xf1ead7 }));
  body.position.y = 0.75;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), new THREE.MeshLambertMaterial({ color: hostile ? 0x6d2626 : 0xe5b98c }));
  head.position.y = 1.5;
  group.add(body, head);
  group.position.set(x, terrainHeight(x, z) + 1, z);
  group.userData = { hostile, direction: Math.random() * Math.PI * 2, speed: hostile ? 0.7 : 0.35 };
  scene.add(group);
  mobs.push(group);
}
for (let i = 0; i < 5; i++) addMob(-12 + i * 5, 8 + i * 2, false);
for (let i = 0; i < 3; i++) addMob(12 - i * 4, -10 - i * 3, true);

const remotePlayers = new Map();
const socket = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}`);
socket.addEventListener("message", e => {
  const msg = JSON.parse(e.data);
  if (msg.type === "chat") addMessage(`${msg.name}: ${msg.text}`);
  if (msg.type === "welcome") {
    addMessage("Connecté au serveur");
    for (const p of msg.players) if (p.id !== msg.id) createRemote(p);
  }
  if (msg.type === "join") createRemote(msg.player);
  if (msg.type === "leave") {
    const model = remotePlayers.get(msg.id);
    if (model) scene.remove(model);
    remotePlayers.delete(msg.id);
  }
  if (msg.type === "move") {
    let model = remotePlayers.get(msg.player.id);
    if (!model) model = createRemote(msg.player);
    model.position.set(msg.player.x, msg.player.y, msg.player.z);
    model.rotation.y = msg.player.yaw;
  }
});

function createRemote(player) {
  if (remotePlayers.has(player.id)) return remotePlayers.get(player.id);
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, 0.5), new THREE.MeshLambertMaterial({ color: 0x48a0dd }));
  body.position.y = 0.9;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), new THREE.MeshLambertMaterial({ color: 0xe5b98c }));
  head.position.y = 1.75;
  group.add(body, head);
  group.position.set(player.x, player.y, player.z);
  scene.add(group);
  remotePlayers.set(player.id, group);
  return group;
}

let last = performance.now();
let networkTimer = 0;
let worldTime = 0.28;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  let forward = 0, right = 0;
  if (keys.has("KeyW") || keys.has("KeyZ")) forward++;
  if (keys.has("KeyS")) forward--;
  if (keys.has("KeyD")) right++;
  if (keys.has("KeyA") || keys.has("KeyQ")) right--;
  const length = Math.hypot(forward, right) || 1;
  forward /= length; right /= length;
  const speed = 5;
  move((right * Math.cos(yaw) - forward * Math.sin(yaw)) * speed * dt, 0, (-right * Math.sin(yaw) - forward * Math.cos(yaw)) * speed * dt);
  if (keys.has("Space") && player.onGround) {
    player.velocityY = 7;
    player.onGround = false;
  }
  player.velocityY -= 20 * dt;
  move(0, player.velocityY * dt, 0);

  networkTimer += dt;
  if (socket.readyState === WebSocket.OPEN && networkTimer > 0.08) {
    socket.send(JSON.stringify({ type: "move", x: player.x, y: player.feetY, z: player.z, yaw }));
    networkTimer = 0;
  }

  for (const mob of mobs) {
    mob.userData.direction += (Math.random() - 0.5) * dt * 0.8;
    const dx = Math.cos(mob.userData.direction) * mob.userData.speed * dt;
    const dz = Math.sin(mob.userData.direction) * mob.userData.speed * dt;
    mob.position.x += dx;
    mob.position.z += dz;
    mob.position.y = terrainHeight(Math.round(mob.position.x), Math.round(mob.position.z)) + 1;
    mob.rotation.y = mob.userData.direction;
    const distance = Math.hypot(mob.position.x - player.x, mob.position.z - player.z);
    if (mob.userData.hostile && distance < 1.2) {
      player.velocityY = 4;
      move(-dx * 3, 0, -dz * 3);
      document.querySelector("#damage").style.borderWidth = "18px";
      setTimeout(() => document.querySelector("#damage").style.borderWidth = "0", 120);
    }
  }

  worldTime = (worldTime + dt * 0.002) % 1;
  const angle = worldTime * Math.PI * 2;
  sun.position.set(Math.cos(angle) * 35, Math.sin(angle) * 35, 10);
  const daylight = THREE.MathUtils.clamp(Math.sin(angle) * 0.8 + 0.35, 0.12, 1);
  sun.intensity = daylight * 2.2;
  skyLight.intensity = daylight * 1.7;
  const night = 1 - daylight;
  scene.background.setRGB(0.53 * daylight, 0.72 * daylight, 0.92 * daylight);
  scene.fog.color.copy(scene.background);

  updateCamera();
  const hit = getTarget();
  outline.visible = Boolean(hit);
  if (hit) outline.position.copy(hit.object.position);
  renderer.render(scene, camera);
}

updateCamera();
requestAnimationFrame(animate);

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
