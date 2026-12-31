// © 2026 Công ty TNHH Di Sản Số (disansohoa.com). Bảo lưu mọi quyền.
// Được tham khảo khi ghi rõ nguồn; nghiêm cấm sao chép khi chưa xin phép. Điều kiện đầy đủ: LICENSE.md
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createAssembly } from './assembly.js?v=bitdoc7';

// ============================================================================
// 2. APPLICATION STATE & SCENE INITIALIZATION
// ============================================================================
const canvas = document.getElementById('webglCanvas');
const viewport = document.getElementById('viewport');

// ---- Thiết bị và chế độ đồ hoạ ----
// "Nhẹ" (điện thoại): cấu kiện đang đứng yên được gộp thành vài khối lớn (mục 4b) nên mỗi khung hình chỉ còn
// vài lượt vẽ thay vì gần 4.000; nhờ vậy điện thoại vẫn có nét cạnh, bóng đổ và độ nét cao. Máy yếu thì tự
// hạ dần chất lượng (GFX_TIERS). Mặc định tự chọn theo thiết bị; người dùng đổi được ở bảng thiết lập.
const GFX_KEY = 'dmt.gfx';
const isPhoneLike = () => window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) <= 560;
let savedGfx = null;
try { savedGfx = localStorage.getItem(GFX_KEY); } catch { /* trình duyệt chặn bộ nhớ cục bộ */ }
const LITE = savedGfx ? savedGfx === 'lite' : isPhoneLike();
// Các mức chất lượng của chế độ nhẹ, từ cao xuống thấp. Bắt đầu ở mức cao nhất; đo thấy khung hình chậm thì
// tự hạ một mức (measureFrame) và giữ mức đó cho tới khi đóng thẻ trình duyệt.
const GFX_TIERS = [
  { dpr: 2, edges: true, shadows: true },
  { dpr: 2, edges: true, shadows: false },
  { dpr: 1.5, edges: true, shadows: false },
  { dpr: 1.25, edges: false, shadows: false },
];
const TIER_KEY = 'dmt.tier';
const gfx = { tier: 0, edges: true, shadows: true, hold: 90, n: 0, sum: 0, last: 0 };
if (LITE) {
  try { gfx.tier = Math.max(0, Math.min(GFX_TIERS.length - 1, Number(sessionStorage.getItem(TIER_KEY)) || 0)); } catch { /* trình duyệt chặn bộ nhớ phiên */ }
  gfx.edges = GFX_TIERS[gfx.tier].edges;
  gfx.shadows = GFX_TIERS[gfx.tier].shadows;
}
// Nét cạnh rộng đúng một điểm ảnh vẽ, nên màn hình mật độ cao (điện thoại) thấy nét mảnh hơn: tô đậm bù lại
let edgeGain = 1;
const edgeOp = (v) => Math.min(0.9, v * edgeGain);
// Chỉ vẽ lại khi có thay đổi: máy quay chuyển động, đang diễn hoạt, hoặc người xem vừa thao tác
let renderFrames = 4;
const requestRender = (n = 2) => { if (n > renderFrames) renderFrames = n; };
// Bố cục gọn (trùng điều kiện với @media trong styles.css): bảng bên thành ngăn kéo phủ lên, không chiếm chỗ khung nhìn
const isCompact = () => window.innerWidth <= 820 || window.innerHeight <= 480;
// Điện thoại nằm ngang (trùng @media (max-height: 480px) and (orientation: landscape)): chú thích thành dải phụ đề ở đáy
const isLandscapePhone = () => window.innerHeight <= 480 && window.innerWidth > window.innerHeight;
/** Bề rộng cột bên phải đang che khung nhìn khi điện thoại nằm ngang (thẻ thông tin cấu kiện). */
function sidePanelWidth() {
  if (!isLandscapePhone()) return 0;
  const info = document.getElementById('infoCard');
  return info && !info.classList.contains('hidden') ? info.offsetWidth + 16 : 0;
}

const state = {
  modelInfo: null,
  meshesById: new Map(),
  allMeshes: [],
  selectedIds: new Set(),
  activeCardId: null,
  isOrtho: false,
  autoRotate: false,
  isolate: false,
  outlineEnabled: !LITE,
  ghostEnabled: true,
  ghostOpacity: 0.10,
  clayMode: false,
  clayColor: '#e4dfd5',
  multiSelect: false,
  explode: 0,
  playingExplode: false,
  explodeDir: 1,
  sectionMode: 'none',
  sectionOffset: 0,
  swiperIndex: 0,
  // Chế độ diễn hoạt quy trình lắp dựng (assembly.js)
  build: { active: false, playing: false, t: 0, speed: 1, follow: true, stepIdx: -1, asm: null, lastNow: 0 },
};

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LITE ? GFX_TIERS[gfx.tier].dpr : 2));
renderer.setSize(viewport.clientWidth, viewport.clientHeight);
if (LITE) edgeGain = Math.max(1, Math.min(2, renderer.getPixelRatio()));
renderer.shadowMap.enabled = true; // bật / tắt bóng theo mức chất lượng bằng keyLight.castShadow
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// 2.437 cấu kiện: chỉ dựng lại bản đồ bóng khi có cấu kiện đổi vị trí / ẩn hiện
renderer.shadowMap.autoUpdate = false;
let shadowDirty = true;
// Không ép tông màu (ACES / Neutral làm lệch sắc gỗ): màu hiển thị = màu vật liệu của tệp gốc × ánh sáng trắng
renderer.toneMapping = THREE.LinearToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.localClippingEnabled = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#28282a');

// Cameras (Perspective + Orthographic)
const aspect = viewport.clientWidth / Math.max(1, viewport.clientHeight);
const perspCam = new THREE.PerspectiveCamera(38, aspect, 0.08, 320);
const DEFAULT_CAM_POS = new THREE.Vector3(19.5, 10.5, 23.5);
const DEFAULT_TARGET = new THREE.Vector3(0, 4.7, 0);
// Vị trí máy quay trong mã viết cho khung ngang (rộng / cao ≈ 1,45). Khung hẹp hơn thì lùi ra theo hệ số k
// để bề ngang nhìn thấy không đổi; màn dọc dùng thêm góc nhìn rộng hơn.
function viewFit() {
  // tỉ lệ của phần khung nhìn không bị cột chú thích che
  const a = Math.max(120, viewport.clientWidth - sidePanelWidth()) / Math.max(1, viewport.clientHeight);
  const fov = a < 0.8 ? 50 : 38;
  // bố cục gọn không có bảng hai bên nên cho mô hình chiếm bề ngang nhiều hơn
  const ref = Math.tan(THREE.MathUtils.degToRad(19)) * (isCompact() ? 1.12 : 1.45);
  const now = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * a;
  // điện thoại nằm ngang: màn hình thấp, cho máy quay tiến gần hơn để mô hình không quá nhỏ
  return { fov, k: Math.max(isLandscapePhone() ? 0.9 : 1, Math.min(2.6, ref / now)) };
}
function fitPos(target, pos) {
  const { k } = viewFit();
  return target.clone().add(pos.clone().sub(target).multiplyScalar(k));
}
perspCam.fov = viewFit().fov;
perspCam.position.copy(fitPos(DEFAULT_TARGET, DEFAULT_CAM_POS));
let lastFitK = viewFit().k; // hệ số lùi máy quay đang áp dụng, để chỉnh lại khi màn hình đổi tỉ lệ

const orthoFrustumH = 16;
const orthoCam = new THREE.OrthographicCamera(
  (-orthoFrustumH * aspect) / 2,
  (orthoFrustumH * aspect) / 2,
  orthoFrustumH / 2,
  -orthoFrustumH / 2,
  -120,
  240
);
let activeCam = perspCam;

function syncCameraViewOffset() {
  const w = Math.max(1, viewport.clientWidth);
  const h = Math.max(1, viewport.clientHeight);
  const leftOpen = !document.getElementById('leftPanel')?.classList.contains('hidden');
  const infoEl = document.getElementById('infoCard');
  const infoOpen = !!infoEl && !infoEl.classList.contains('hidden');
  const rightOpen = !document.getElementById('rightDrawer')?.classList.contains('hidden');

  // Máy tính: bảng thiết lập bên trái, thẻ thông tin / tư liệu bên phải, dải thẻ hoặc bảng lắp dựng phía dưới
  let padLeft = leftOpen ? 250 : 0;
  let padRight = rightOpen ? 320 : (infoOpen ? 365 : 0);
  let padTop = 0;
  let padBottom = state.build.active ? 232 : 156;
  let kBottom = 0.42;

  if (isCompact()) {
    // Điện thoại: khung 3D phủ trọn màn hình, dải tiêu đề và phần điều khiển nổi lên trên.
    // Tâm nhìn dời vào giữa phần còn trống, tính theo chiều cao thật của từng phần.
    const land = isLandscapePhone();
    const hOf = (id) => document.getElementById(id)?.offsetHeight || 0;
    padLeft = 0;
    padRight = sidePanelWidth();
    padTop = document.body.classList.contains('immersive') ? 0 : (document.querySelector('.page-header')?.offsetHeight || 0);
    if (state.build.active) {
      padBottom = hOf('buildPanel');
      if (infoOpen && !land) padTop += infoEl.offsetHeight + 8; // đang lắp dựng: thẻ thông tin nằm phía trên
    } else if (infoOpen && !land) {
      padBottom = infoEl.offsetHeight + 12; // thẻ thông tin là tấm trượt ở đáy, thay chỗ dải nút
    } else {
      padBottom = land ? 0 : hOf('assemblyDock') + 16; // nằm ngang: hai nút nép ở góc phải, không chắn giữa đáy
    }
    kBottom = 0.5;
  }

  // Shift optical center to the center of the unobstructed canvas region
  const shiftX = -(padLeft - padRight) * 0.5;
  const shiftY = padBottom * kBottom - padTop * 0.5;

  perspCam.setViewOffset(w, h, shiftX, shiftY, w, h);
  orthoCam.setViewOffset(w, h, shiftX, shiftY, w, h);
  perspCam.updateProjectionMatrix();
  orthoCam.updateProjectionMatrix();
  requestRender();
}

const controls = new OrbitControls(activeCam, renderer.domElement);
controls.target.copy(DEFAULT_TARGET);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.maxDistance = 110;
controls.minDistance = 0.45;
controls.update();

// Studio 3-point lighting + shadow-receiving invisible studio floor
const hemiLight = new THREE.HemisphereLight(0xffffff, 0x8c8c8c, 1.9);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
keyLight.position.set(15, 26, 17);
keyLight.castShadow = gfx.shadows;
keyLight.shadow.mapSize.set(LITE ? 2048 : 4096, LITE ? 2048 : 4096);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 80;
keyLight.shadow.camera.left = -17;
keyLight.shadow.camera.right = 17;
keyLight.shadow.camera.top = 17;
keyLight.shadow.camera.bottom = -17;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.015;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xffffff, 0.8);
fillLight.position.set(-16, 11, -14);
scene.add(fillLight);

const underFill = new THREE.DirectionalLight(0xffffff, 0.45);
underFill.position.set(0, -5, 3);
scene.add(underFill);

const groundPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(120, 120),
  new THREE.ShadowMaterial({ opacity: 0.34 })
);
groundPlane.rotation.x = -Math.PI / 2;
groundPlane.position.y = 0.001;
groundPlane.receiveShadow = true;
groundPlane.visible = gfx.shadows; // không có bóng đổ thì không cần mặt hứng bóng
scene.add(groundPlane);

// Post-processing Outline Composer
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, activeCam);
composer.addPass(renderPass);

const outlinePass = new OutlinePass(
  new THREE.Vector2(viewport.clientWidth, viewport.clientHeight),
  scene,
  activeCam
);
outlinePass.edgeStrength = 3.2;
outlinePass.edgeGlow = 0.35;
outlinePass.edgeThickness = 1.6;
outlinePass.pulsePeriod = 0;
outlinePass.visibleEdgeColor.set('#ffffff');
outlinePass.hiddenEdgeColor.set('#9ca3af');
composer.addPass(outlinePass);
composer.addPass(new OutputPass());

// ============================================================================
// 3. MATERIALS PALETTE (WOOD, STONE, CLAY, GHOST, CLIPPING PLANES)
// ============================================================================
const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1.60);

// Vật liệu lấy nguyên màu từ tệp FBX (model-info.json → materials: “Gỗ mộc”, “Đá”), lập khi nạp mô hình.
// Không phủ vân gỗ hay đổi sắc độ theo loại cấu kiện.
const texturedMaterials = {};
let fallbackMaterial = null;
function buildFileMaterials() {
  for (const [name, m] of Object.entries(state.modelInfo.materials)) {
    texturedMaterials[name] = new THREE.MeshStandardMaterial({
      color: new THREE.Color(m.color),
      roughness: m.roughness,
      metalness: 0,
      side: THREE.DoubleSide,
    });
  }
  fallbackMaterial = Object.values(texturedMaterials)[0];
  // bản sáng hơn của từng vật liệu: đánh dấu cấu kiện đang chuyển động khi tắt viền nổi (chế độ đồ hoạ nhẹ)
  for (const [name, m] of Object.entries(texturedMaterials)) {
    const hi = m.clone();
    hi.emissive = new THREE.Color(0xffb35c);
    hi.emissiveIntensity = 0.32;
    highlightMaterials[name] = hi;
  }
}
const highlightMaterials = {};
let movingSet = new Set();
const baseMaterialOf = (mesh) => (state.clayMode ? clayMaterial : (texturedMaterials[mesh.userData.matType] || fallbackMaterial));
/** Đổi vật liệu sáng cho các cấu kiện đang chuyển động; trả vật liệu gốc cho cấu kiện vừa dừng. */
function markMoving(list) {
  const next = new Set(list);
  for (const m of movingSet) if (!next.has(m)) m.material = baseMaterialOf(m);
  for (const m of next) if (!movingSet.has(m)) m.material = highlightMaterials[m.userData.matType] || baseMaterialOf(m);
  movingSet = next;
}

const clayMaterial = new THREE.MeshStandardMaterial({
  color: new THREE.Color(state.clayColor),
  roughness: 0.74,
  metalness: 0.02,
  side: THREE.DoubleSide,
});

const ghostMaterial = new THREE.MeshStandardMaterial({
  color: 0xcfc8bc,
  roughness: 0.75,
  metalness: 0.0,
  transparent: true,
  opacity: state.ghostOpacity,
  depthWrite: false,
  side: THREE.DoubleSide,
});

// Danh sách mặt cắt lập từ lưới cột đo trên mô hình (model-info.json → grid)
const sectionModes = new Map();
function buildSectionModes() {
  const g = state.modelInfo.grid;
  const sel = document.getElementById('selSectionMode');
  sel.innerHTML = '<option value="none">Không cắt (nguyên khối)</option>';
  const add = (key, label, normal, constant) => {
    sectionModes.set(key, { normal, constant });
    const o = document.createElement('option');
    o.value = key;
    o.textContent = label;
    sel.appendChild(o);
  };
  const fmt = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2).replace('.', ',');
  g.viOrder.forEach((v, i) => {
    const z = g.viZ[v];
    // giữ lại nửa nhà phía tim nhà để mặt cắt quay ra ngoài
    add('vi_' + v, `Cắt ngang nhà qua tim vì ${i + 1} — ${v} (Z = ${fmt(z)} m)`, z >= 0 ? [0, 0, -1] : [0, 0, 1], Math.abs(z));
  });
  add('tim_nha', 'Cắt dọc nhà qua tim nóc (X = 0)', [-1, 0, 0], 0);
  for (const x of g.cotCaiX) add('cai_' + x, `Cắt dọc nhà qua hàng cột cái ${x < 0 ? 'trái' : 'phải'} (X = ${fmt(x)} m)`, x < 0 ? [1, 0, 0] : [-1, 0, 0], Math.abs(x));
  for (const x of g.cotQuanX) add('quan_' + x, `Cắt dọc nhà qua hàng cột quân ${x < 0 ? 'trái' : 'phải'} (X = ${fmt(x)} m)`, x < 0 ? [1, 0, 0] : [-1, 0, 0], Math.abs(x));
}

function syncClippingPlanes() {
  const mode = sectionModes.get(state.sectionMode);
  const planes = mode ? [clipPlane] : [];
  if (mode) {
    clipPlane.normal.set(...mode.normal);
    clipPlane.constant = mode.constant + state.sectionOffset;
  }

  const allMats = [...Object.values(texturedMaterials), ...Object.values(highlightMaterials), clayMaterial, ghostMaterial];
  if (batch.ready) allMats.push(batch.ghostMat, batch.edgeMat);
  for (const m of allMats) {
    m.clippingPlanes = planes;
    m.clipShadows = true;
    m.needsUpdate = true;
  }
  shadowDirty = true;
  requestRender();
}

// ============================================================================
// 4. LOAD MODEL & METADATA
// ============================================================================
const loadingStatus = document.getElementById('loadingStatus');
const loadingFill = document.getElementById('loadingFill');
const loadingOverlay = document.getElementById('loadingOverlay');

let modelRoot = null;

async function initApp() {
  loadingFill.style.width = '30%';
  const infoResp = await fetch('./assets/models/model-info.json?v=bitdoc7');
  state.modelInfo = await infoResp.json();
  // Thông tin chung của từng loại cấu kiện nằm ở bảng types; ghép vào từng cấu kiện cho phần còn lại của giao diện dùng
  for (const [pid, p] of Object.entries(state.modelInfo.parts)) {
    state.modelInfo.parts[pid] = { ...state.modelInfo.types[p.kind], ...p };
  }
  buildFileMaterials();
  buildSectionModes();
  loadingFill.style.width = '50%';

  // Bản tĩnh (dist/) kèm tệp mô hình nén gzip sẵn, vì nhiều máy chủ tĩnh không nén tệp .glb.
  // server.mjs tự nén brotli nên ở đó dùng tệp .glb thường. Trình duyệt quá cũ, không tự giải nén được, cũng dùng tệp thường.
  const useGz = state.modelInfo.glbGz && 'DecompressionStream' in window;
  const modelUrl = `./assets/models/${useGz ? state.modelInfo.glbGz : state.modelInfo.glb}?v=bitdoc7`;
  const resp = await fetch(modelUrl);
  if (!resp.ok) throw new Error(`Không tải được mô hình (${resp.status})`);
  const total = Number(resp.headers.get('content-length')) || 0;
  const reader = resp.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    if (total) loadingFill.style.width = `${50 + Math.round(Math.min(1, loaded / total) * 45)}%`;
  }
  let bytes = new Uint8Array(loaded);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.length;
  }
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    // tệp còn ở dạng gzip (máy chủ gửi nguyên tệp .gz): giải nén tại trình duyệt
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const loader = new GLTFLoader();
  const gltf = await new Promise((resolve, reject) => loader.parse(bytes.buffer, '', resolve, reject));

  // Build lookup map tolerant to Three.js PropertyBinding.sanitizeNodeName() stripping '.'
  const sanitizedMap = new Map();
  for (const rawKey of Object.keys(state.modelInfo.parts)) {
    sanitizedMap.set(rawKey, rawKey);
    sanitizedMap.set(THREE.PropertyBinding.sanitizeNodeName(rawKey), rawKey);
  }

  modelRoot = new THREE.Group();
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    const candidate =
      obj.userData?.partId ||
      obj.parent?.userData?.partId ||
      sanitizedMap.get(obj.name) ||
      sanitizedMap.get(obj.parent?.name) ||
      obj.name ||
      obj.parent?.name;
    const partId = candidate;
    const meta = state.modelInfo.parts[partId];
    const matType = meta?.materialType || obj.material?.name;

    obj.userData.partId = partId;
    obj.userData.matType = matType;
    obj.userData.basePos = obj.position.clone();
    obj.userData.explodeVec = meta?.explodeVec || [0, 0, 0];
    obj.userData.explodeStage = meta?.explodeStage ?? 1;
    obj.userData.explodeZ = meta?.explodeZ || 0;
    // đinh, chốt, chêm, nêm: quá nhỏ, không đổ bóng
    obj.userData.shadow = !meta?.tiny;

    obj.material = texturedMaterials[matType] || fallbackMaterial;
    obj.castShadow = obj.userData.shadow;
    obj.receiveShadow = false;

    // Nét cạnh đã tính sẵn khi nhập mô hình (nút con kiểu LINES trong GLB)
    const edgeLines = obj.children.find((c) => c.isLineSegments);
    if (edgeLines) {
      edgeLines.material = new THREE.LineBasicMaterial({ color: 0x22170e, transparent: true, opacity: edgeOp(0.28) });
      edgeLines.raycast = () => {}; // không tham gia chọn cấu kiện
      obj.userData.edgeLines = edgeLines;
    }

    state.meshesById.set(partId, obj);
    state.allMeshes.push(obj);
  });

  // Reparent meshes directly into modelRoot to preserve exact world coordinates
  for (const m of state.allMeshes) {
    modelRoot.add(m);
  }
  scene.add(modelRoot);

  document.getElementById('partCounter').textContent = `${state.allMeshes.length.toLocaleString('vi')} cấu kiện`;
  const dockAll = document.getElementById('btnDockShowAll');
  if (dockAll) dockAll.textContent = `🌐 Hiện đủ toàn nhà (${state.allMeshes.length.toLocaleString('vi')})`;

  state.build.asm = createAssembly(state.allMeshes);
  if (LITE) buildBatch();
  buildAssemblyStepsUI();

  buildCategoryTreeUI();
  buildScholarlyCardsUI();
  buildPhotoDrawerUI();
  refreshVisualState();

  loadingFill.style.width = '100%';
  loadingStatus.textContent = `Đã sẵn sàng ${state.allMeshes.length.toLocaleString('vi')} cấu kiện từ ${state.modelInfo.sourceFile}`;
  setTimeout(() => loadingOverlay.classList.add('fade-out'), 220);
  // gỡ hẳn lớp nạp sau khi mờ xong, để nó không còn nằm đè lên khung 3D
  setTimeout(() => loadingOverlay.classList.add('hidden'), 900);
}

// ============================================================================
// 4b. GỘP CẤU KIỆN ĐỨNG YÊN (chế độ đồ hoạ nhẹ)
//
// 2.437 cấu kiện vẽ riêng là gần 4.000 lượt vẽ mỗi khung hình, quá nặng cho điện thoại. Ở đây mọi cấu kiện
// được chép vào một khối hình học lớn cho mỗi vật liệu (kèm một khối nét cạnh), xếp theo thứ tự "lắp xong"
// của quy trình 18 bước. Nhờ thứ tự đó, tại mọi thời điểm các cấu kiện đã lắp xong luôn là một đoạn đầu của
// khối, vẽ bằng một lượt (setDrawRange). Cấu kiện đang chuyển động, đang được chọn, hoặc khi mô hình bị
// tách rời thì vẫn vẽ riêng như cũ. Cấu kiện đã nằm trong khối gộp được chuyển sang lớp ẩn (HIDDEN_LAYER):
// không vẽ riêng nữa nhưng mesh.visible giữ nguyên nên vẫn chạm chọn được.
// ============================================================================
const HIDDEN_LAYER = 7;
// Nét cạnh của cấu kiện vẽ riêng nằm ở lớp này: khi mô hình bị tách rời (gần 4.000 lượt vẽ) thì tạm bỏ lớp
// nét cạnh trong lúc đang xoay / đang chuyển động cho mượt, khung đứng yên cuối cùng vẽ lại đủ nét.
const EDGE_LAYER = 2;
const batch = { ready: false, groups: [], order: [], finishT: null, k: -1, mode: '', hadSel: false, ghostMat: null, edgeMat: null };

function buildBatch() {
  // thời điểm mỗi cấu kiện về vị trí lắp khít lần cuối (keyframe cuối của nó)
  const endT = new Map();
  for (const p of state.build.asm.parts) endT.set(p.mesh, p.track.length ? p.track[p.track.length - 1].t : 0);
  const order = state.allMeshes.map((m, i) => [m, endT.get(m) ?? 0, i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]);
  batch.order = order.map((o) => o[0]);
  batch.finishT = Float64Array.from(order, (o) => o[1]);
  batch.order.forEach((m, i) => {
    m.userData.rank = i;
    m.userData.inBatch = false;
    m.userData.edgeLines?.layers.set(EDGE_LAYER);
  });
  perspCam.layers.enable(EDGE_LAYER);
  orthoCam.layers.enable(EDGE_LAYER);

  batch.edgeMat = new THREE.LineBasicMaterial({ color: 0x22170e, transparent: true, opacity: edgeOp(0.3) });
  // bản mờ của khối gộp lùi ra sau một chút để không lấp lánh trên cấu kiện đang chọn (vẽ riêng, cùng vị trí)
  batch.ghostMat = ghostMaterial.clone();
  batch.ghostMat.polygonOffset = true;
  batch.ghostMat.polygonOffsetFactor = 1;
  batch.ghostMat.polygonOffsetUnits = 2;

  const byMat = new Map();
  for (const m of batch.order) {
    const key = m.userData.matType;
    if (!byMat.has(key)) byMat.set(key, []);
    byMat.get(key).push(m);
  }
  // dữ liệu đã lên bộ nhớ đồ hoạ thì bỏ bản trong bộ nhớ thường; cần lại (mất bối cảnh đồ hoạ) thì refillBatch() tính lại
  const freeAfterUpload = function () { this.array = null; };

  for (const [matType, list] of byMat) {
    const { pos, nor, idx, eidx, ranks, triEnd, edgeEnd } = batchArrays(list);

    const bound = new THREE.Sphere(new THREE.Vector3(0, 5, 0), 60);
    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(pos, 3).onUpload(freeAfterUpload);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true).onUpload(freeAfterUpload));
    geo.setIndex(new THREE.BufferAttribute(idx, 1).onUpload(freeAfterUpload));
    geo.boundingSphere = bound;
    const mesh = new THREE.Mesh(geo, texturedMaterials[matType] || fallbackMaterial);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.raycast = () => {}; // chạm chọn vẫn dò trên từng cấu kiện riêng

    const egeo = new THREE.BufferGeometry();
    egeo.setAttribute('position', posAttr); // nét cạnh dùng chung bộ đỉnh với khối mặt
    egeo.setIndex(new THREE.BufferAttribute(eidx, 1).onUpload(freeAfterUpload));
    egeo.boundingSphere = bound;
    const lines = new THREE.LineSegments(egeo, batch.edgeMat);
    lines.frustumCulled = false;
    lines.raycast = () => {};

    modelRoot.add(mesh, lines);
    batch.groups.push({ matType, list, mesh, lines, ranks, triEnd, edgeEnd });
  }
  batch.ready = true;
}

/** Mảng đỉnh, pháp tuyến và chỉ số của một khối gộp, tính từ từng cấu kiện ở vị trí lắp khít. */
function batchArrays(list) {
  // mảng gốc của một thuộc tính đỉnh, dù nó nằm riêng hay xen kẽ trong bộ đệm chung
  const rawOf = (attr) => (attr.isInterleavedBufferAttribute
    ? { a: attr.data.array, stride: attr.data.stride, off: attr.offset }
    : { a: attr.array, stride: attr.itemSize, off: 0 });
  let nv = 0, ni = 0, ne = 0;
  for (const m of list) {
    nv += m.geometry.attributes.position.count;
    ni += m.geometry.index.count;
    const eg = m.userData.edgeLines?.geometry;
    if (eg?.index && eg.attributes.position.count === m.geometry.attributes.position.count) ne += eg.index.count;
  }
  const pos = new Float32Array(nv * 3);
  const nor = new Int8Array(nv * 3);
  const idx = new Uint32Array(ni);
  const eidx = new Uint32Array(ne);
  const ranks = new Int32Array(list.length);
  const triEnd = new Uint32Array(list.length);
  const edgeEnd = new Uint32Array(list.length);
  let v0 = 0, i0 = 0, e0 = 0;
  list.forEach((m, j) => {
    const g = m.geometry;
    const P = rawOf(g.attributes.position);
    const N = rawOf(g.attributes.normal);
    const n = g.attributes.position.count;
    // cấu kiện không xoay, co giãn đều: toạ độ thật = toạ độ lượng tử × tỉ lệ + vị trí lắp khít
    const sc = m.scale.x, bp = m.userData.basePos;
    for (let i = 0; i < n; i++) {
      const a = i * P.stride + P.off, b = i * N.stride + N.off, o = (v0 + i) * 3;
      pos[o] = P.a[a] * sc + bp.x;
      pos[o + 1] = P.a[a + 1] * sc + bp.y;
      pos[o + 2] = P.a[a + 2] * sc + bp.z;
      nor[o] = N.a[b];
      nor[o + 1] = N.a[b + 1];
      nor[o + 2] = N.a[b + 2];
    }
    const ia = g.index.array;
    for (let i = 0; i < ia.length; i++) idx[i0 + i] = ia[i] + v0;
    i0 += ia.length;
    const eg = m.userData.edgeLines?.geometry;
    if (eg?.index && eg.attributes.position.count === n) {
      const ea = eg.index.array;
      for (let i = 0; i < ea.length; i++) eidx[e0 + i] = ea[i] + v0;
      e0 += ea.length;
    }
    v0 += n;
    ranks[j] = m.userData.rank;
    triEnd[j] = i0;
    edgeEnd[j] = e0;
  });
  return { pos, nor, idx, eidx, ranks, triEnd, edgeEnd };
}

/** Bộ nhớ đồ hoạ vừa được cấp lại: tính lại dữ liệu của các khối gộp để three nạp lên lần nữa. */
function refillBatch() {
  if (!batch.ready) return;
  for (const g of batch.groups) {
    const a = batchArrays(g.list);
    g.mesh.geometry.attributes.position.array = a.pos; // nét cạnh dùng chung bộ đỉnh này
    g.mesh.geometry.attributes.normal.array = a.nor;
    g.mesh.geometry.index.array = a.idx;
    g.lines.geometry.index.array = a.eidx;
  }
}

function setBatched(m, on) {
  if (m.userData.inBatch === on) return;
  m.userData.inBatch = on;
  m.layers.set(on ? HIDDEN_LAYER : 0);
  if (m.userData.edgeLines) m.userData.edgeLines.layers.set(on ? HIDDEN_LAYER : EDGE_LAYER);
}

/** Chọn phần nào vẽ bằng khối gộp, phần nào vẽ riêng, theo trạng thái hiện tại. Gọi sau mọi thay đổi hiển thị. */
function syncBatch() {
  if (!batch.ready) return;
  const b = state.build;
  const n = batch.order.length;
  const hasSel = state.selectedIds.size > 0;
  // tách rời hoặc tách độc lập: không cấu kiện nào còn ở vị trí lắp khít / còn hiện → vẽ riêng toàn bộ
  let mode = 'solid';
  if (state.explode > 0.0005 || (hasSel && state.isolate)) mode = 'off';
  else if (hasSel && state.ghostEnabled) mode = 'ghost';

  let k = 0; // số cấu kiện đầu (theo thứ tự lắp xong) do khối gộp vẽ
  if (mode !== 'off') {
    k = n;
    if (b.active) {
      let lo = 0, hi = n;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (batch.finishT[mid] <= b.t + 1e-6) lo = mid + 1;
        else hi = mid;
      }
      k = lo;
    }
  }

  if (mode !== batch.mode || hasSel || batch.hadSel) {
    // đổi chế độ hoặc có cấu kiện đang chọn (luôn vẽ riêng để làm nổi): soát lại toàn bộ
    for (let i = 0; i < n; i++) {
      const m = batch.order[i];
      setBatched(m, i < k && !(hasSel && state.selectedIds.has(m.userData.partId)));
    }
  } else if (k !== batch.k) {
    const from = Math.max(0, Math.min(k, batch.k)), to = Math.max(k, batch.k);
    for (let i = from; i < to; i++) setBatched(batch.order[i], i < k);
  }
  batch.mode = mode;
  batch.k = k;
  batch.hadSel = hasSel;

  const ghost = mode === 'ghost';
  for (const g of batch.groups) {
    let lo = 0, hi = g.ranks.length; // số cấu kiện của nhóm vật liệu này nằm trong k cấu kiện đầu
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (g.ranks[mid] < k) lo = mid + 1;
      else hi = mid;
    }
    const tri = lo ? g.triEnd[lo - 1] : 0;
    const edge = lo ? g.edgeEnd[lo - 1] : 0;
    g.mesh.visible = tri > 0;
    g.mesh.geometry.setDrawRange(0, tri);
    g.mesh.material = ghost ? batch.ghostMat : (state.clayMode ? clayMaterial : (texturedMaterials[g.matType] || fallbackMaterial));
    g.mesh.castShadow = !ghost;
    g.lines.visible = edge > 0 && gfx.edges && (!ghost || state.ghostOpacity > 0.16);
    g.lines.geometry.setDrawRange(0, edge);
  }
  batch.ghostMat.opacity = state.ghostOpacity;
  batch.edgeMat.opacity = edgeOp(ghost ? 0.08 : (state.clayMode ? 0.24 : 0.3));
}

// ============================================================================
// 5. VISUAL STATE REFRESH (SELECTION, OUTLINE, GHOSTING, ISOLATE, CLAY)
// ============================================================================
function refreshVisualState() {
  const hasSelection = state.selectedIds.size > 0;
  const btnIsolate = document.getElementById('btnIsolate');
  btnIsolate.disabled = !hasSelection;
  if (!hasSelection && state.isolate) {
    state.isolate = false;
    updateToggleLabel('lblIsolate', false);
  }

  ghostMaterial.opacity = state.ghostOpacity;
  clayMaterial.color.set(state.clayColor);

  const selectedMeshes = [];
  const planes = sectionModes.has(state.sectionMode) ? [clipPlane] : [];

  for (const mesh of state.allMeshes) {
    const pid = mesh.userData.partId;
    const isSel = state.selectedIds.has(pid);
    const baseMat = state.clayMode
      ? clayMaterial
      : (texturedMaterials[mesh.userData.matType] || fallbackMaterial);

    if (hasSelection) {
      if (isSel) {
        mesh.visible = true;
        mesh.material = baseMat;
        mesh.castShadow = mesh.userData.shadow;
        if (mesh.userData.edgeLines) {
          mesh.userData.edgeLines.visible = gfx.edges;
          mesh.userData.edgeLines.material.opacity = edgeOp(0.42);
          mesh.userData.edgeLines.material.clippingPlanes = planes;
        }
        selectedMeshes.push(mesh);
      } else if (state.isolate) {
        mesh.visible = false;
      } else if (state.ghostEnabled) {
        mesh.visible = true;
        mesh.material = ghostMaterial;
        mesh.castShadow = false;
        if (mesh.userData.edgeLines) {
          mesh.userData.edgeLines.visible = gfx.edges && state.ghostOpacity > 0.16;
          mesh.userData.edgeLines.material.opacity = edgeOp(0.08);
          mesh.userData.edgeLines.material.clippingPlanes = planes;
        }
      } else {
        mesh.visible = true;
        mesh.material = baseMat;
        mesh.castShadow = mesh.userData.shadow;
        if (mesh.userData.edgeLines) {
          mesh.userData.edgeLines.visible = gfx.edges;
          mesh.userData.edgeLines.material.opacity = edgeOp(0.28);
          mesh.userData.edgeLines.material.clippingPlanes = planes;
        }
      }
    } else {
      mesh.visible = true;
      mesh.material = baseMat;
      mesh.castShadow = mesh.userData.shadow;
      if (mesh.userData.edgeLines) {
        mesh.userData.edgeLines.visible = gfx.edges;
        mesh.userData.edgeLines.material.opacity = edgeOp(state.clayMode ? 0.24 : 0.30);
        mesh.userData.edgeLines.material.clippingPlanes = planes;
      }
    }
  }

  outlinePass.selectedObjects = state.outlineEnabled ? selectedMeshes : [];
  // Ghi lại ý định ẩn/hiện để chế độ lắp dựng chỉ ẩn thêm cấu kiện CHƯA tới lượt lắp
  for (const mesh of state.allMeshes) mesh.userData.visWanted = mesh.visible;
  shadowDirty = true;
  movingSet = new Set();
  if (state.build.active) applyBuildPose();
  syncBatch();
  syncCategoryCheckboxes();
  updateInfoCard();
  syncAssemblyUI();
  syncCameraViewOffset();
}

// ============================================================================
// 6. STAGED CARPENTRY EXPLODE & SMOOTH RE-ASSEMBLY ("LẮP MỘNG ⇄ THÁO MỘNG")
// ============================================================================
let explodeTween = null;

function smoothStepWindow(t, a, b) {
  if (t <= a) return 0;
  if (t >= b) return 1;
  const u = (t - a) / (b - a);
  return u * u * (3 - 2 * u);
}

function syncAssemblyUI() {
  const pct = Math.round(state.explode * 100);
  const isExploded = pct > 0;

  const btnDockAssemble = document.getElementById('btnDockAssemble');
  const btnDockExplode = document.getElementById('btnDockExplode');
  const btnDockShowAll = document.getElementById('btnDockShowAll');
  const btnInfoAssemble = document.getElementById('btnInfoAssembleToggle');
  const btnResetExplode = document.getElementById('btnResetExplode');
  const btnIsolateQuick = document.getElementById('btnIsolateQuick');

  if (btnDockAssemble) {
    btnDockAssemble.textContent = isExploded ? '🔗 Ghép khít lại vào nhau' : '✓ Đang ghép khít (0%)';
    btnDockAssemble.classList.toggle('call-to-assemble', isExploded);
    btnDockAssemble.classList.toggle('active-assembled', !isExploded);
  }
  if (btnDockExplode) {
    btnDockExplode.textContent = isExploded ? `🔧 Đang tách mộng (${pct}%)` : '🔧 Tách rời xem mộng';
    btnDockExplode.classList.toggle('active-exploded', isExploded);
  }
  if (btnDockShowAll) {
    const partialView = state.isolate || state.sectionMode !== 'none';
    btnDockShowAll.classList.toggle('hidden', !partialView);
  }
  if (btnInfoAssemble) {
    btnInfoAssemble.textContent = isExploded ? '🔗 Ghép khít lại (0%)' : '🔧 Tách xem mộng';
    btnInfoAssemble.classList.toggle('needs-assemble', isExploded);
  }
  if (btnResetExplode) {
    btnResetExplode.textContent = isExploded ? '🔗 Ghép khít lại' : '✓ Đã ghép khít';
    btnResetExplode.classList.toggle('needs-assemble', isExploded);
  }
  if (btnIsolateQuick) {
    btnIsolateQuick.textContent = state.isolate ? '🌐 Hiện lại toàn khung' : '🎯 Tách độc lập';
  }
}

function applyExplode(tNorm) {
  const clamped = Math.max(0, Math.min(1, tNorm));
  state.explode = clamped;
  const pct = Math.round(clamped * 100);
  document.getElementById('inpExplode').value = String(pct);
  document.getElementById('valExplode').textContent = `${pct}%`;

  // Các bộ vì giãn ra theo chiều dọc nhà ở nửa sau của thanh trượt, để lộ mộng xà dọc và mối nối hoành
  const kz = smoothStepWindow(clamped, 0.4, 1.0);
  for (const mesh of state.allMeshes) {
    const stg = mesh.userData.explodeStage;
    const v = mesh.userData.explodeVec;
    let k = 0;
    if (stg === 1) k = smoothStepWindow(clamped, 0.00, 0.38);      // Lớp mái (rui, mè, tàu mái, then co), đinh, chốt, chêm, nêm
    else if (stg === 2) k = smoothStepWindow(clamped, 0.22, 0.72); // Hoành, thượng lương, guốc, đấu, xà dọc
    else if (stg === 3) k = smoothStepWindow(clamped, 0.48, 1.00); // Câu đầu, con chồng, cột trốn, đầu dư, nghé, xà nách, bẩy

    const base = mesh.userData.basePos;
    mesh.position.set(base.x + v[0] * k, base.y + v[1] * k, base.z + v[2] * k + mesh.userData.explodeZ * kz);
  }
  shadowDirty = true;
  syncBatch();
  requestRender();
  syncAssemblyUI();
}

function tweenExplodeTo(targetNorm, duration = 780) {
  if (state.build.active) exitBuildMode(false);
  state.playingExplode = false;
  const playBtn = document.getElementById('btnPlayExplode');
  if (playBtn) playBtn.textContent = '▶ Tự động diễn hoạt Tháo ⇄ Lắp';

  const from = state.explode;
  const to = Math.max(0, Math.min(1, targetNorm));
  if (Math.abs(to - from) < 0.004) {
    explodeTween = null;
    applyExplode(to);
    return;
  }
  explodeTween = {
    t0: performance.now(),
    dur: duration,
    from,
    to,
  };
}

// ============================================================================
// 6b. QUY TRÌNH LẮP DỰNG 18 BƯỚC (dòng thời gian trong assembly.js)
// ============================================================================
const buildEls = {
  panel: document.getElementById('buildPanel'),
  play: document.getElementById('btnBuildPlay'),
  range: document.getElementById('inpBuildTime'),
  stepPill: document.getElementById('valBuildStep'),
  chips: document.getElementById('buildChips'),
  no: document.getElementById('buildStepNo'),
  title: document.getElementById('buildTitle'),
  action: document.getElementById('buildAction'),
  rule: document.getElementById('buildRule'),
  desc: document.getElementById('buildDesc'),
  count: document.getElementById('buildCount'),
  follow: document.getElementById('btnBuildFollow'),
};

function buildAssemblyStepsUI() {
  const asm = state.build.asm;
  buildEls.chips.innerHTML = '';
  asm.steps.forEach((st, i) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'build-chip';
    chip.dataset.step = String(i);
    chip.innerHTML = `<span class="chip-no">${i + 1}</span>${st.short}`;
    chip.title = st.title;
    chip.onclick = () => seekBuildStep(i, true);
    buildEls.chips.appendChild(chip);
  });
  const dockBtn = document.getElementById('btnDockBuild');
  if (dockBtn) dockBtn.textContent = `🏗 Quy trình lắp dựng ${asm.steps.length} bước`;
}

function followBuildCamera(stepIdx, duration = 950) {
  if (!state.build.follow || state.isOrtho) return;
  const cam = state.build.asm.steps[stepIdx]?.cam;
  if (!cam) return;
  const target = new THREE.Vector3(...cam.target);
  tweenCameraTo(target, fitPos(target, new THREE.Vector3(...cam.pos)), duration);
}

// Đặt tư thế cấu kiện theo state.build.t và cập nhật bảng thuyết minh
function applyBuildPose() {
  const b = state.build;
  const asm = b.asm;
  if (!asm) return;
  const { moving, placed } = asm.pose(b.t);
  shadowDirty = true;

  // Viền sáng cấu kiện đang được lắp (nếu người dùng không tự chọn cấu kiện nào)
  if (state.selectedIds.size === 0) {
    outlinePass.selectedObjects = state.outlineEnabled ? moving.filter((m) => m.visible) : [];
    // tắt viền nổi thì làm sáng vật liệu của cấu kiện đang lắp
    markMoving(state.outlineEnabled ? [] : moving);
  } else {
    markMoving([]);
  }

  const idx = asm.stepIndexAt(b.t);
  const st = asm.steps[idx];
  const act = asm.actionAt(b.t);
  const done = b.t >= asm.duration - 0.05;

  buildEls.range.value = String(Math.round((b.t / asm.duration) * 1000));
  buildEls.stepPill.textContent = `Bước ${idx + 1}/${asm.steps.length}`;
  buildEls.count.textContent = `${placed.toLocaleString('vi')}/${asm.total.toLocaleString('vi')} cấu kiện`;
  buildEls.play.textContent = b.playing ? '⏸ Tạm dừng' : (done ? '↺ Dựng lại' : '▶ Chạy tiếp');
  buildEls.play.dataset.state = b.playing ? 'playing' : (done ? 'done' : 'paused'); // bản điện thoại vẽ biểu tượng theo trạng thái
  buildEls.action.textContent = done
    ? 'Hoàn thành: khung nhà và hệ mái gỗ đã dựng xong.'
    : (act ? `Đang lắp: ${act.label}` : '');

  if (idx !== b.stepIdx) {
    b.stepIdx = idx;
    buildEls.no.textContent = String(idx + 1);
    buildEls.title.textContent = st.title;
    buildEls.rule.textContent = st.rule;
    buildEls.desc.textContent = st.desc;
    buildEls.chips.querySelectorAll('.build-chip').forEach((chip, i) => {
      chip.classList.toggle('active', i === idx);
      chip.classList.toggle('done', i < idx);
    });
    buildEls.chips.querySelector('.build-chip.active')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    followBuildCamera(idx);
  }
  syncBatch();
  requestRender();
}

function seekBuildTime(t) {
  const b = state.build;
  b.t = Math.max(0, Math.min(b.asm.duration, t));
  applyBuildPose();
}

function seekBuildStep(idx, autoplay = false) {
  const b = state.build;
  const i = Math.max(0, Math.min(b.asm.steps.length - 1, idx));
  if (autoplay) b.playing = true;
  b.stepIdx = -1; // buộc cập nhật thuyết minh + máy quay kể cả khi bấm lại đúng bước đang xem
  seekBuildTime(b.asm.steps[i].t0);
}

function enterBuildMode() {
  const b = state.build;
  if (!b.asm) return;

  // Trả mô hình về trạng thái ghép khít, bỏ chọn / bỏ cắt trước khi diễn hoạt
  state.playingExplode = false;
  explodeTween = null;
  applyExplode(0);
  state.selectedIds.clear();
  state.activeCardId = null;
  state.isolate = false;
  updateToggleLabel('lblIsolate', false);
  highlightActiveCard();

  b.active = true;
  b.playing = true;
  b.t = 0;
  b.stepIdx = -1;
  viewport.classList.add('build-mode');
  buildEls.panel.classList.remove('hidden');
  // màn hình hẹp: gấp hai ngăn kéo lại cho thoáng khung nhìn
  if (isCompact()) {
    if (!document.getElementById('leftPanel').classList.contains('hidden')) document.getElementById('btnCollapseLeft').click();
    if (!document.getElementById('rightDrawer').classList.contains('hidden')) document.getElementById('btnCollapseRight').click();
  }
  refreshVisualState();
}

function exitBuildMode(resetCamera = true) {
  const b = state.build;
  if (!b.active) return;
  b.active = false;
  b.playing = false;
  b.asm.reset();
  markMoving([]);
  shadowDirty = true;
  viewport.classList.remove('build-mode');
  buildEls.panel.classList.add('hidden');
  if (resetCamera && !state.isOrtho) tweenCameraTo(DEFAULT_TARGET, fitPos(DEFAULT_TARGET, DEFAULT_CAM_POS), 700);
  refreshVisualState();
}

function toggleBuildPlay() {
  const b = state.build;
  if (!b.playing && b.t >= b.asm.duration - 0.05) {
    b.stepIdx = -1;
    b.t = 0;
  }
  b.playing = !b.playing;
  applyBuildPose();
}

document.getElementById('btnDockBuild').onclick = () => enterBuildMode();
document.getElementById('btnBuildOpen').onclick = () => enterBuildMode();
document.getElementById('btnBuildExit').onclick = () => exitBuildMode(true);
buildEls.play.onclick = () => toggleBuildPlay();
document.getElementById('btnBuildPrev').onclick = () => {
  const b = state.build;
  const cur = b.asm.stepIndexAt(b.t);
  // Đang giữa bước thì về đầu bước đó, đang ở đầu bước thì lùi một bước
  const atStart = b.t - b.asm.steps[cur].t0 < 0.6;
  seekBuildStep(atStart ? cur - 1 : cur);
};
document.getElementById('btnBuildNext').onclick = () => {
  const b = state.build;
  const cur = b.asm.stepIndexAt(b.t);
  if (cur >= b.asm.steps.length - 1) {
    b.playing = false;
    seekBuildTime(b.asm.duration);
  } else {
    seekBuildStep(cur + 1);
  }
};
document.getElementById('btnBuildRestart').onclick = () => seekBuildStep(0, true);
buildEls.range.oninput = (e) => {
  state.build.playing = false;
  seekBuildTime((Number(e.target.value) / 1000) * state.build.asm.duration);
};
document.getElementById('selBuildSpeed').onchange = (e) => {
  state.build.speed = Number(e.target.value) || 1;
};
buildEls.follow.onclick = () => {
  state.build.follow = !state.build.follow;
  buildEls.follow.classList.toggle('on', state.build.follow);
  buildEls.follow.textContent = state.build.follow ? '🎥 Máy quay bám bước' : '🎥 Máy quay tự do';
  if (state.build.follow) followBuildCamera(state.build.asm.stepIndexAt(state.build.t), 700);
};

// ============================================================================
// 7. CAMERA TWEENING & 6 ORTHOGRAPHIC ARCHITECTURAL VIEWS
// ============================================================================
let camTween = null;

function tweenCameraTo(targetPos, camPos, duration = 560) {
  camTween = {
    t0: performance.now(),
    dur: duration,
    fromTarget: controls.target.clone(),
    toTarget: targetPos.clone(),
    fromPos: activeCam.position.clone(),
    toPos: camPos.clone(),
  };
}

function focusOnSelected() {
  if (state.selectedIds.size === 0) return;
  const box = new THREE.Box3();
  for (const id of state.selectedIds) {
    const m = state.meshesById.get(id);
    if (m) box.expandByObject(m);
  }
  if (box.isEmpty()) return;
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const dir = activeCam.position.clone().sub(controls.target).normalize();
  if (dir.lengthSq() < 0.01) dir.set(0.68, 0.35, 0.64).normalize();

  const dist = Math.max(1.15, sphere.radius * 2.55) * viewFit().k;
  const newPos = sphere.center.clone().addScaledVector(dir, dist);
  if (state.isOrtho) {
    activeCam.zoom = Math.min(4.5, Math.max(0.75, 3.8 / Math.max(0.6, sphere.radius)));
    activeCam.updateProjectionMatrix();
  }
  tweenCameraTo(sphere.center, newPos, 520);
}

function setProjectionMode(useOrtho) {
  state.isOrtho = useOrtho;
  document.getElementById('lblProjection').textContent = useOrtho ? 'Trực giao' : 'Phối cảnh';
  document.getElementById('orthoGrid').classList.toggle('hidden', !useOrtho);

  if (useOrtho) {
    state.autoRotate = false;
    updateToggleLabel('lblAutoRotate', false);
    orthoCam.position.copy(perspCam.position);
    orthoCam.quaternion.copy(perspCam.quaternion);
    orthoCam.zoom = 1.05;
    orthoCam.updateProjectionMatrix();
    activeCam = orthoCam;
  } else {
    perspCam.position.copy(orthoCam.position);
    perspCam.quaternion.copy(orthoCam.quaternion);
    activeCam = perspCam;
  }

  controls.object = activeCam;
  renderPass.camera = activeCam;
  outlinePass.renderCamera = activeCam;
  controls.update();
}

function applyOrthoPreset(preset) {
  if (!state.isOrtho) setProjectionMode(true);
  document.querySelectorAll('.ortho-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.ortho === preset);
  });

  const c = new THREE.Vector3(0, 5.0, 0);
  const D = 45;
  const map = {
    vi1:  new THREE.Vector3(c.x, c.y, +D), // Mặt hồi nhìn từ đầu +Z (vì 1)
    vi2:  new THREE.Vector3(c.x, c.y, -D), // Mặt hồi nhìn từ đầu −Z (vì 6)
    tien: new THREE.Vector3(+D, c.y, 0),   // Mặt đứng dọc nhà, phía mái phải (+X)
    hau:  new THREE.Vector3(-D, c.y, 0),   // Mặt đứng dọc nhà, phía mái trái (−X)
    dinh: new THREE.Vector3(c.x, +D, 0.001), // Mặt bằng mái (+Y)
    day:  new THREE.Vector3(c.x, -D, 0.001), // Mặt ngửa bụng vì (-Y)
  };

  // Compute exact responsive orthographic zoom so the full 12.55m × 6.44m span fits inside unobstructed canvas
  const w = Math.max(240, viewport.clientWidth);
  const h = Math.max(200, viewport.clientHeight);
  const leftOpen = !document.getElementById('leftPanel')?.classList.contains('hidden');
  const infoOpen = !document.getElementById('infoCard')?.classList.contains('hidden');
  const rightOpen = !document.getElementById('rightDrawer')?.classList.contains('hidden');
  const compact = isCompact();
  const padL = compact ? 8 : (leftOpen ? 255 : 16);
  const padR = compact ? 8 : (rightOpen ? 325 : (infoOpen ? 375 : 24));
  const padB = compact && window.innerHeight <= 480 ? 70 : 175;

  const availW = Math.max(260, w - padL - padR);
  const availH = Math.max(220, h - padB - 24);
  const worldPerPxAtZoom1 = orthoFrustumH / h;

  // Khối nhà rộng 11,5 m (X) × cao 10,2 m × dài 17,5 m (Z)
  const spanW = (preset === 'tien' || preset === 'hau') ? 18.6 : 12.6;
  const spanH = (preset === 'dinh' || preset === 'day') ? 18.6 : 11.2;
  const zoomToFitW = (availW * worldPerPxAtZoom1) / spanW;
  const zoomToFitH = (availH * worldPerPxAtZoom1) / spanH;

  orthoCam.zoom = Math.max(0.2, Math.min(1.35, Math.min(zoomToFitW, zoomToFitH)));
  orthoCam.updateProjectionMatrix();
  syncCameraViewOffset();
  tweenCameraTo(c, map[preset] || map.vi1, 460);
}

// ============================================================================
// 8. UI BUILDERS (INFO CARD, CATEGORY TREE, 9 SCHOLARLY CARDS, ARCHIVAL PHOTOS)
// ============================================================================
function updateToggleLabel(elId, isOn, onText = 'Bật', offText = 'Tắt') {
  const el = document.getElementById(elId);
  el.textContent = isOn ? onText : offText;
  el.className = isOn ? 'state-on' : 'state-off';
}

function updateInfoCard() {
  const cardEl = document.getElementById('infoCard');
  if (state.selectedIds.size === 0) {
    cardEl.classList.add('hidden');
    return;
  }
  cardEl.classList.remove('hidden');

  if (state.activeCardId) {
    const sc = state.modelInfo.scholarlyCards.find((c) => c.id === state.activeCardId);
    if (sc) {
      document.getElementById('infoCat').textContent = `Chuyên đề khớp mộng (${state.selectedIds.size} cấu kiện)`;
      document.getElementById('infoTitle').textContent = sc.title;
      document.getElementById('infoDims').textContent = 'Nháy đúp hoặc bấm "Tách độc lập" / kéo "Bóc tách khớp mộng" để soi chi tiết ẩn';
      document.getElementById('infoJoint').textContent = sc.quote;
      document.getElementById('infoDesc').textContent = sc.detail;
      return;
    }
  }

  const ids = Array.from(state.selectedIds);
  if (ids.length === 1) {
    const meta = state.modelInfo.parts[ids[0]];
    if (!meta) return;
    document.getElementById('infoCat').textContent = `${meta.category} · ${meta.groupVi}`;
    document.getElementById('infoTitle').textContent = meta.name;
    document.getElementById('infoDims').textContent = `Mã gốc: ${meta.blenderObject || ids[0]} | ${meta.dimensions}`;
    document.getElementById('infoJoint').textContent = meta.jointType;
    document.getElementById('infoDesc').textContent = meta.description;
  } else {
    const first = state.modelInfo.parts[ids[0]];
    document.getElementById('infoCat').textContent = `Đang chọn nhóm (${ids.length} cấu kiện)`;
    document.getElementById('infoTitle').textContent = first ? `${first.category} & cấu kiện liên đới` : `${ids.length} cấu kiện`;
    document.getElementById('infoDims').textContent = first ? `Tiêu biểu: ${first.dimensions}` : '';
    document.getElementById('infoJoint').textContent = first ? first.jointType : '';
    document.getElementById('infoDesc').textContent = 'Bấm "Tách độc lập" để ẩn toàn bộ khung xung quanh, hoặc kéo thanh "Bóc tách khớp mộng" ở cột trái để quan sát bề mặt tiếp giáp âm – dương.';
  }
}

function buildCategoryTreeUI() {
  const container = document.getElementById('categoryTree');
  container.innerHTML = '';

  const counts = {};
  for (const p of Object.values(state.modelInfo.parts)) {
    counts[p.category] = (counts[p.category] || 0) + 1;
  }

  for (const grp of state.modelInfo.categoryGroups) {
    const h = document.createElement('div');
    h.className = 'cat-group-title';
    h.textContent = grp.group;
    container.appendChild(h);

    for (const catName of grp.items) {
      const row = document.createElement('div');
      row.className = 'cat-item';
      const cbId = 'cb_' + catName.replace(/\W+/g, '_');
      row.innerHTML = `
        <label for="${cbId}">
          <input type="checkbox" id="${cbId}" data-cat="${catName}" />
          <span>${catName}</span>
        </label>
        <span class="cat-count">${counts[catName] || 0}</span>
      `;
      const cb = row.querySelector('input');
      cb.addEventListener('change', () => {
        state.activeCardId = null;
        highlightActiveCard();
        state.multiSelect = true;
        updateToggleLabel('lblSelectMode', true, 'Đa cấu kiện', 'Đơn lẻ');

        for (const [pid, meta] of Object.entries(state.modelInfo.parts)) {
          if (meta.category === catName) {
            if (cb.checked) state.selectedIds.add(pid);
            else state.selectedIds.delete(pid);
          }
        }
        refreshVisualState();
      });
      container.appendChild(row);
    }
  }
}

function syncCategoryCheckboxes() {
  document.querySelectorAll('#categoryTree input[type="checkbox"]').forEach((cb) => {
    const cat = cb.dataset.cat;
    const matching = Object.entries(state.modelInfo.parts).filter(([, m]) => m.category === cat);
    cb.checked = matching.length > 0 && matching.every(([id]) => state.selectedIds.has(id));
  });
}

function buildScholarlyCardsUI() {
  const track = document.getElementById('cardsTrack');
  const dots = document.getElementById('swiperDots');
  track.innerHTML = '';
  dots.innerHTML = '';

  const cards = state.modelInfo.scholarlyCards;
  cards.forEach((sc, idx) => {
    const el = document.createElement('article');
    el.className = 'scholar-card';
    el.dataset.cardId = sc.id;
    el.innerHTML = `
      <div class="sc-title">
        <span>${idx + 1}. ${sc.title}</span>
      </div>
      <p class="sc-quote">${sc.quote}</p>
    `;
    el.addEventListener('click', () => {
      state.activeCardId = sc.id;
      state.selectedIds.clear();
      sc.partIds.forEach((pid) => {
        if (state.meshesById.has(pid)) state.selectedIds.add(pid);
      });
      highlightActiveCard();
      refreshVisualState();
      if (sc.cameraPreset === 'ortho_left' || sc.cameraPreset === 'ortho_vi1') {
        applyOrthoPreset('vi1');
      } else {
        if (state.isOrtho) setProjectionMode(false);
        focusOnSelected();
      }
    });
    track.appendChild(el);
  });

  const maxPage = Math.max(1, cards.length - 2);
  for (let p = 0; p < maxPage; p++) {
    const d = document.createElement('span');
    d.className = 'dot' + (p === 0 ? ' active' : '');
    d.addEventListener('click', () => setSwiperPage(p));
    dots.appendChild(d);
  }
}

function highlightActiveCard() {
  document.querySelectorAll('.scholar-card').forEach((el) => {
    el.classList.toggle('active', el.dataset.cardId === state.activeCardId);
  });
}

function setSwiperPage(pageIdx) {
  const cards = state.modelInfo.scholarlyCards;
  const maxPage = Math.max(0, cards.length - 3);
  state.swiperIndex = Math.max(0, Math.min(maxPage, pageIdx));
  const track = document.getElementById('cardsTrack');
  const firstCard = track.querySelector('.scholar-card');
  if (firstCard) {
    const stepPx = firstCard.offsetWidth + 10;
    track.style.transform = `translateX(${-state.swiperIndex * stepPx}px)`;
  }
  document.querySelectorAll('#swiperDots .dot').forEach((d, i) => {
    d.classList.toggle('active', i === state.swiperIndex);
  });
}

function buildPhotoDrawerUI() {
  const list = document.getElementById('photoList');
  list.innerHTML = '';
  for (const ph of state.modelInfo.referencePhotos) {
    const item = document.createElement('div');
    item.className = 'photo-item';
    item.innerHTML = `
      <img src="${ph.src}" alt="${ph.title}" loading="lazy" />
      <div class="photo-meta">
        <div class="photo-title">${ph.title}</div>
        <div class="photo-src">${ph.source}</div>
        <div class="photo-cap">${ph.caption}</div>
      </div>
    `;
    item.addEventListener('click', () => {
      openModal(
        ph.title,
        `<p><strong>${ph.source}</strong></p><p style="margin-top:6px;">${ph.caption}</p><img src="${ph.src}" alt="${ph.title}" />`
      );
    });
    list.appendChild(item);
  }
}

// ============================================================================
// 9. RAYCASTING & POINTER / MOUSE EVENTS
// ============================================================================
const raycaster = new THREE.Raycaster();
raycaster.layers.enableAll(); // cấu kiện đã vào khối gộp nằm ở lớp ẩn nhưng vẫn phải chạm chọn được
const pointer = new THREE.Vector2();
let downXY = null;

function pickMesh(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, activeCam);

  // Only test visible meshes (if Isolate is ON, hidden meshes are ignored!)
  const candidates = state.allMeshes.filter((m) => m.visible);
  const hits = raycaster.intersectObjects(candidates, false);
  if (hits.length === 0) return null;

  // If ghosting is active and user clicks through a ghosted shell toward a solid selected mesh, prefer solid or closest non-ghost if very close, otherwise closest hit
  return hits[0].object;
}

canvas.addEventListener('pointerdown', (e) => {
  downXY = { x: e.clientX, y: e.clientY, button: e.button };
});

canvas.addEventListener('pointerup', (e) => {
  if (!downXY) return;
  const dist = Math.hypot(e.clientX - downXY.x, e.clientY - downXY.y);
  const btn = downXY.button;
  downXY = null;
  if (dist > 5) return;

  if (btn === 0) {
    // Left click: select component
    const hit = pickMesh(e.clientX, e.clientY);
    if (!hit) return;
    const pid = hit.userData.partId;
    state.activeCardId = null;
    highlightActiveCard();

    if (state.multiSelect || e.shiftKey) {
      if (state.selectedIds.has(pid)) state.selectedIds.delete(pid);
      else state.selectedIds.add(pid);
    } else {
      state.selectedIds.clear();
      state.selectedIds.add(pid);
    }
    refreshVisualState();
  } else if (btn === 2) {
    // Right click: deselect clicked item or clear all selection & exit isolate mode
    const hit = pickMesh(e.clientX, e.clientY);
    state.activeCardId = null;
    highlightActiveCard();
    if (hit && state.multiSelect && state.selectedIds.has(hit.userData.partId)) {
      state.selectedIds.delete(hit.userData.partId);
    } else {
      state.selectedIds.clear();
      state.isolate = false;
      updateToggleLabel('lblIsolate', false);
    }
    refreshVisualState();
  }
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('dblclick', (e) => {
  const hit = pickMesh(e.clientX, e.clientY);
  if (hit && !state.selectedIds.has(hit.userData.partId)) {
    state.activeCardId = null;
    highlightActiveCard();
    if (!state.multiSelect) state.selectedIds.clear();
    state.selectedIds.add(hit.userData.partId);
    refreshVisualState();
  }
  focusOnSelected();
});

// ============================================================================
// 10. WIRE ALL UI CONTROLS & MODALS
// ============================================================================
function openModal(title, htmlContent) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = htmlContent;
  document.getElementById('modalBackdrop').classList.remove('hidden');
}

const GUIDE_HTML = `
  <h4>0. Quy trình lắp dựng 18 bước</h4>
  <ul>
    <li><strong>Nút “🏗 Quy trình lắp dựng”:</strong> Diễn lại đúng 18 bước do người dựng mô hình cung cấp: chân tảng &rarr; lắp bẩy vào cột quân &rarr; dựng cột cái &rarr; dựng cột quân có bẩy &rarr; nghiêng cột cái, lồng xà nách &rarr; phía đối diện &rarr; các bộ vì bên cạnh &rarr; xà dọc &rarr; đấu đầu cột cái &rarr; câu đầu &rarr; đấu, con chồng, trụ trốn &rarr; dép hoành &rarr; hoành &rarr; tàu mái, lá mái, then co &rarr; hoành gộp chân rui &rarr; rui &rarr; mè &rarr; chèn nêm, hoàn thành.</li>
    <li><strong>Chiều chuyển động theo lỗ mộng đo trên mô hình:</strong> bẩy lùa từ đầu cột quân vào rãnh hở đỉnh. Xà nách, xà dọc, con chồng, nghé đều là mộng thắt: thân mộng vào ở chỗ cao nhất của lỗ mộng rồi tụt xuống cho gờ thắt khóa lại. Xà nách hạ xuống trong lúc cột cái dựng dần lên; xà dọc thả ngang đỉnh lỗ mộng, hai bộ vì dựng lên ngậm mộng rồi xà mới tụt xuống. Đinh gỗ cắm sau khi đặt đấu, trừ đấu không có lỗ thông thì đặt đinh trước. Mọi con chêm, nêm đều chèn theo chiều ngang.</li>
    <li><strong>Điều khiển:</strong> bấm thẻ bước để nhảy tới bước đó, kéo thanh thời gian để tua, phím <code>Space</code> chạy / dừng, phím <code>&larr;</code> <code>&rarr;</code> lùi / tiến một bước.</li>
  </ul>
  <h4>1. Điều khiển Camera 3D</h4>
  <ul>
    <li><strong>Kéo chuột trái:</strong> Xoay 360° quanh ngôi nhà &amp; nút mộng.</li>
    <li><strong>Cuộn con lăn chuột:</strong> Thu phóng cận cảnh vào từng hốc mộng âm – dương.</li>
    <li><strong>Kéo chuột phải:</strong> Trượt (Pan) tâm nhìn.</li>
    <li><strong>Trên điện thoại:</strong> một ngón để xoay, hai ngón để thu phóng và trượt; chạm vào cấu kiện để chọn, chạm hai lần để phóng tới. Bảng thiết lập và tư liệu mở bằng hai nút ở góc trên.</li>
  </ul>
  <h4>2. Tương tác Soi Chi tiết Ẩn (Mộng, Nghé, Vạt mòi, Chốt gỗ)</h4>
  <ul>
    <li><strong>Click chuột trái vào cấu kiện:</strong> Làm nổi đường viền sáng và chuyển toàn bộ khung xung quanh sang chế độ <em>Xuyên thấu mờ (10%)</em> để thấy rõ vị trí mộng bên trong.</li>
    <li><strong>Nháy đúp (Double-click):</strong> Tự động bay camera phóng cận cảnh vào cấu kiện/nút mộng đang chọn.</li>
    <li><strong>Click chuột phải ra nền trống:</strong> Bỏ chọn tất cả và thoát chế độ Tách độc lập.</li>
    <li><strong>Hiển thị độc lập (Isolate):</strong> Ẩn toàn bộ cấu kiện khác để soi 360° từng <em>rãnh mộng trên cột, thân mộng xà, lỗ đinh gỗ và lỗ chốt</em>.</li>
    <li><strong>Bóc tách khớp mộng &amp; Bổ mặt cắt xuyên tâm:</strong> Kéo thanh trượt Bóc tách để xem thứ tự rút chốt – mở mộng, hoặc chọn <em>Bổ mặt cắt qua tim vì / tim cột</em> để xẻ qua lõi cột khi khung nhà đang lắp khít.</li>
  </ul>
`;

// THUOC_TAM_NEW — mọi số dưới đây đo trên mô hình (đơn vị gốc cm, đổi ra m)
const THUOC_TAM_HTML = `
  <h4>1. Lưới cột đo từ tệp gốc <code>Cau_kien_nha_bit_doc_5_gian.fbx</code></h4>
  <p>Mô hình giữ nguyên hình học và màu vật liệu của tệp gốc, gồm <strong>2.437 cấu kiện</strong> trên <strong>6 bộ vì</strong> (mã gốc VR5, VR3, VR, VR2, VR4, VR6; ở đây đánh số vì 1 đến vì 6) và <strong>5 gian</strong>.</p>
  <ul>
    <li><strong>Dọc nhà:</strong> gian giữa <code>4,36 m</code>, bốn gian bên mỗi gian <code>3,03 m</code>; tim vì hồi đến tim vì hồi <code>16,48 m</code>; hệ mái dài phủ bì <code>17,48 m</code>.</li>
    <li><strong>Ngang nhà (một bộ vì):</strong> hai cột cái cách nhau <code>5,25 m</code>; cột quân đứng ngoài cột cái <code>1,75 m</code>; mũi bẩy vươn tới <code>5,57 m</code> tính từ tim nhà; mép lá tàu mái dưới ở <code>5,76 m</code> (rộng phủ bì <code>11,52 m</code>).</li>
    <li><strong>Cột:</strong> cột cái cao <code>7,00 m</code>, đường kính <code>48,5 cm</code>, trên chân đá cao <code>55 cm</code>; cột quân cao <code>3,51 m</code>, đường kính <code>40 cm</code>, trên trụ đá cao <code>45 cm</code>.</li>
  </ul>
  <h4>2. Cao độ (cos) các lớp cấu kiện</h4>
  <ul>
    <li><strong>+3,01 / +5,08 / +6,04 / +7,13 m:</strong> đáy bốn tầng xà dọc cột cái (tiết diện 36 × 30 cm).</li>
    <li><strong>+3,41 m:</strong> đáy xà dọc cột quân; <strong>+3,52 → +3,94 m:</strong> xà nách.</li>
    <li><strong>+3,59 → +4,91 m:</strong> rãnh mộng dài ở mặt ngoài cột cái, chứa thân mộng xà nách và ba con chồng mái dưới.</li>
    <li><strong>+6,31 → +7,60 m:</strong> đấu ôm cột, hai tấm nghé, xà nghé và đầu dư trong rãnh đầu cột cái.</li>
    <li><strong>+7,43 → +7,65 m:</strong> đấu đầu cột cái; <strong>+7,60 → +8,10 m:</strong> câu đầu dài 6,21 m.</li>
    <li><strong>+7,93 → +9,55 m:</strong> vì nóc gồm năm lớp con chồng mỗi bên, hai cặp cột trốn, rường bụng.</li>
    <li><strong>+9,81 → +10,12 m:</strong> thượng lương 31 × 31 cm; đỉnh rui ở <code>+10,18 m</code>.</li>
  </ul>
  <h4>3. Hệ mái</h4>
  <ul>
    <li><strong>Mái dưới (mỗi bên):</strong> hoành diềm, thanh thế hoành trên đầu cột quân và 3 hàng hoành.</li>
    <li><strong>Mái trên (mỗi bên):</strong> hoành diềm, thanh thế hoành trên đầu cột cái và 5 hàng hoành; thượng lương dùng chung cho hai mái.</li>
    <li><strong>Độ dốc:</strong> hai hàng hoành kề nhau lệch 43,7 cm theo phương ngang và 29,2 cm theo phương đứng, tức khoảng 67% (gần 34°), mặt mái thẳng.</li>
    <li><strong>Rui:</strong> 86 thanh mỗi mặt mái, tim cách tim 20,2 cm; mè 8,9 × 6,4 cm đặt trên lưng rui.</li>
  </ul>
`;

// Căn cứ cho dòng chú thích dưới tiêu đề. Mọi số ở đây đều đo trên mô hình (xem THUOC_TAM_HTML và assembly.js);
// đổi mô hình hay trình tự thì phải soát lại.
const ACCURACY_HTML = `
  <p>Trang này trình bày bản thiết kế chi tiết nhà bít đốc 5 gian của Công ty TNHH Di Sản Số. Mô hình và trình tự lắp ghép đều lấy thẳng từ bản thiết kế đó, không phác hoạ lại.</p>
  <h4>Mô hình</h4>
  <ul>
    <li><strong>Tỉ lệ 1:1.</strong> Mọi cấu kiện mang kích thước thật: cột cái cao 7,00 m, cột quân cao 3,51 m, gian giữa rộng 4,36 m, bốn gian bên mỗi gian 3,03 m.</li>
    <li><strong>Đủ 2.437 cấu kiện.</strong> Mỗi cấu kiện là một khối riêng, từ cột, xà, hoành, rui, mè đến 650 đinh gỗ và 196 nêm, chêm.</li>
    <li><strong>Đủ mộng và lỗ mộng.</strong> Từng mối nối có hình dạng và kích thước thật, kể cả gờ thắt trong lỗ mộng và lỗ đinh.</li>
    <li><strong>Giữ nguyên bản thiết kế.</strong> Bản trên web được chuyển trực tiếp từ tệp thiết kế: không thêm, không bớt, không vẽ lại cấu kiện nào. Màu vật liệu cũng là màu của tệp gốc.</li>
  </ul>
  <h4>Quy trình lắp ghép</h4>
  <ul>
    <li><strong>Trình tự 18 bước</strong> do Di Sản Số biên soạn theo kỹ thuật dựng nhà gỗ truyền thống, đi từ chân tảng, cột, xà nách, xà dọc, câu đầu, con chồng, hoành, tàu mái đến rui, mè và nêm.</li>
    <li><strong>Chuyển động khớp kích thước mộng.</strong> Khoảng nâng, hạ của từng cấu kiện được đo trên mô hình: xà nách hạ 7,4 cm vào mộng thắt, xà dọc tụt 14 cm ở cột cái và 11,5 cm ở cột quân, mỗi con chồng hạ đúng bằng chiều cao nêm của nó.</li>
    <li><strong>Đúng thứ tự đinh và nêm.</strong> Đinh gỗ cắm sau khi đặt đấu, trừ các đấu không có lỗ thông từ trên xuống. Mọi nêm chèn theo chiều ngang.</li>
    <li><strong>Đã rà soát cả quy trình.</strong> Chương trình kiểm tra xác nhận không cấu kiện nào được đặt trước cấu kiện đỡ nó.</li>
  </ul>
  <p class="lic-note">Số đo chi tiết của lưới cột, cao độ và hệ mái nằm ở mục “Thông số &amp; hệ cos”.</p>
`;
const openAccuracy = () => openModal('Độ chính xác của mô hình và quy trình', ACCURACY_HTML);
for (const id of ['btnAccuracy', 'btnAccuracyMark']) document.getElementById(id).onclick = openAccuracy;

// Bản quyền và điều kiện sử dụng. Nội dung phải khớp với public/LICENSE.md.
const LICENSE_HTML = `
  <div class="lic-head">
    <img src="./assets/images/logo-di-san-so.png?v=bitdoc7" alt="Logo Di Sản Số" width="56" height="56" />
    <div>
      <strong>Công ty TNHH Di Sản Số</strong>
      <a href="https://disansohoa.com" target="_blank" rel="noopener">disansohoa.com</a>
    </div>
  </div>
  <p><strong>© 2026 Công ty TNHH Di Sản Số. Bảo lưu mọi quyền.</strong></p>
  <p>Công ty TNHH Di Sản Số là tác giả và chủ sở hữu quyền tác giả của mô hình 3D nhà bít đốc 5 gian (2.437 cấu kiện cùng toàn bộ chi tiết mộng), trình tự lắp dựng 18 bước, phần thuyết minh và giao diện của trang này.</p>
  <h4>Được phép</h4>
  <ul>
    <li>Mọi người được xem và tra cứu miễn phí để tham khảo.</li>
    <li>Được trích dẫn, dẫn đường liên kết hoặc dùng ảnh chụp màn hình để minh hoạ, với điều kiện ghi rõ nguồn.</li>
  </ul>
  <h4>Cách ghi nguồn</h4>
  <p class="lic-cite">Nguồn: Công ty TNHH Di Sản Số (disansohoa.com), mô hình 3D “Nhà bít đốc 5 gian Bắc Bộ”, 2026.</p>
  <p>Đặt dòng ghi nguồn ngay cạnh phần được dùng. Khi đăng trên mạng, kèm đường liên kết về trang này.</p>
  <h4>Nghiêm cấm khi chưa xin phép và được công ty đồng ý</h4>
  <ul>
    <li>Sao chép, tải về để phát tán hoặc đăng lại mô hình, tệp dữ liệu, mã nguồn và nội dung của trang, dù toàn bộ hay một phần.</li>
    <li>Dùng lại mô hình trong sản phẩm, dịch vụ hoặc công trình khác, kể cả khi đã chỉnh sửa.</li>
    <li>Xoá, che hoặc thay thông tin tác giả và logo.</li>
  </ul>
  <h4>Xin phép sử dụng</h4>
  <p>Liên hệ Công ty TNHH Di Sản Số qua trang <a href="https://disansohoa.com" target="_blank" rel="noopener">disansohoa.com</a>.</p>
  <p class="lic-note">Phạm vi trên không gồm thư viện hiển thị three.js (thuộc các tác giả three.js, giấy phép MIT) và ảnh tư liệu trong mục Tư liệu thực địa (thuộc về nguồn ghi kèm từng ảnh).</p>
`;
const openLicense = () => openModal('Bản quyền và giấy phép sử dụng', LICENSE_HTML);
for (const id of ['btnBrand', 'btnLicense', 'btnOwnerMark']) document.getElementById(id).onclick = openLicense;

document.getElementById('btnOpenGuide').onclick = () => openModal('Hướng dẫn thao tác & Khám phá Khớp mộng', GUIDE_HTML);
document.getElementById('btnGuideTop').onclick = () => openModal('Hướng dẫn thao tác & Khám phá Khớp mộng', GUIDE_HTML);
document.getElementById('btnThuocTam').onclick = () => openModal('Thông số hình học và hệ cos (đo trên mô hình)', THUOC_TAM_HTML);
document.getElementById('btnCloseModal').onclick = () => document.getElementById('modalBackdrop').classList.add('hidden');
document.getElementById('modalBackdrop').addEventListener('click', (e) => {
  if (e.target.id === 'modalBackdrop') e.currentTarget.classList.add('hidden');
});

// Left & Right Drawer Collapse/Expand
document.getElementById('btnCollapseLeft').onclick = () => {
  document.getElementById('leftPanel').classList.add('hidden');
  document.getElementById('btnToggleLeft').classList.remove('hidden');
  document.querySelector('.bottom-swiper')?.classList.add('left-collapsed');
  document.getElementById('assemblyDock')?.classList.add('left-collapsed');
  syncCameraViewOffset();
  setSwiperPage(state.swiperIndex);
};
document.getElementById('btnToggleLeft').onclick = () => {
  document.getElementById('leftPanel').classList.remove('hidden');
  document.getElementById('btnToggleLeft').classList.add('hidden');
  document.querySelector('.bottom-swiper')?.classList.remove('left-collapsed');
  document.getElementById('assemblyDock')?.classList.remove('left-collapsed');
  syncCameraViewOffset();
  setSwiperPage(state.swiperIndex);
};
document.getElementById('btnToggleRight').onclick = () => {
  document.getElementById('rightDrawer').classList.remove('hidden');
  document.getElementById('btnToggleRight').classList.add('hidden');
  syncCameraViewOffset();
};
document.getElementById('btnCollapseRight').onclick = () => {
  document.getElementById('rightDrawer').classList.add('hidden');
  document.getElementById('btnToggleRight').classList.remove('hidden');
  syncCameraViewOffset();
};

function restoreFullAssembledFrame(resetCamera = false) {
  state.isolate = false;
  updateToggleLabel('lblIsolate', false);
  if (state.sectionMode !== 'none') {
    state.sectionMode = 'none';
    state.sectionOffset = 0;
    document.getElementById('selSectionMode').value = 'none';
    document.getElementById('inpSectionOffset').value = '0';
    document.getElementById('valSectionOffset').textContent = '0.00m';
    document.getElementById('sectionOffsetRow').classList.add('hidden');
    syncClippingPlanes();
  }
  if (resetCamera) {
    state.selectedIds.clear();
    state.activeCardId = null;
    highlightActiveCard();
    if (state.isOrtho) setProjectionMode(false);
    tweenCameraTo(DEFAULT_TARGET, fitPos(DEFAULT_TARGET, DEFAULT_CAM_POS), 580);
  }
  tweenExplodeTo(0, 760);
  refreshVisualState();
}

// Reset View & Full Re-assembly
document.getElementById('btnResetView').onclick = () => {
  restoreFullAssembledFrame(true);
};
document.getElementById('btnAutoRotate').onclick = () => {
  state.autoRotate = !state.autoRotate;
  updateToggleLabel('lblAutoRotate', state.autoRotate);
};

// Projection & Orthographic Presets
document.getElementById('btnProjection').onclick = () => {
  setProjectionMode(!state.isOrtho);
  if (state.isOrtho) applyOrthoPreset('vi1');
};
document.querySelectorAll('.ortho-btn').forEach((btn) => {
  btn.onclick = () => applyOrthoPreset(btn.dataset.ortho);
});

// Isolate Mode
document.getElementById('btnIsolate').onclick = () => {
  if (state.selectedIds.size === 0) return;
  state.isolate = !state.isolate;
  updateToggleLabel('lblIsolate', state.isolate);
  refreshVisualState();
};
document.getElementById('btnIsolateQuick').onclick = () => {
  if (state.selectedIds.size === 0) return;
  state.isolate = !state.isolate;
  updateToggleLabel('lblIsolate', state.isolate);
  document.getElementById('btnIsolateQuick').textContent = state.isolate ? '🌐 Hiện lại toàn khung' : '🎯 Tách độc lập';
  refreshVisualState();
};
document.getElementById('btnFocusSelected').onclick = () => focusOnSelected();
document.getElementById('btnCloseInfo').onclick = () => {
  state.selectedIds.clear();
  state.activeCardId = null;
  state.isolate = false;
  updateToggleLabel('lblIsolate', false);
  document.getElementById('btnIsolateQuick').textContent = '🎯 Tách độc lập';
  highlightActiveCard();
  refreshVisualState();
};

// Outline Controls
document.getElementById('btnOutline').onclick = () => {
  state.outlineEnabled = !state.outlineEnabled;
  updateToggleLabel('lblOutline', state.outlineEnabled);
  document.getElementById('outlineSub').classList.toggle('hidden', !state.outlineEnabled);
  refreshVisualState();
};
document.getElementById('inpOutlineColor').oninput = (e) => {
  outlinePass.visibleEdgeColor.set(e.target.value);
};
document.getElementById('inpOutlineThick').oninput = (e) => {
  outlinePass.edgeThickness = Number(e.target.value);
  document.getElementById('valOutlineThick').textContent = Number(e.target.value).toFixed(1);
};
document.getElementById('inpOutlineGlow').oninput = (e) => {
  outlinePass.edgeStrength = Number(e.target.value);
  document.getElementById('valOutlineGlow').textContent = Number(e.target.value).toFixed(1);
};

// Ghost Controls
document.getElementById('btnGhost').onclick = () => {
  state.ghostEnabled = !state.ghostEnabled;
  updateToggleLabel('lblGhost', state.ghostEnabled);
  document.getElementById('ghostSub').classList.toggle('hidden', !state.ghostEnabled);
  refreshVisualState();
};
document.getElementById('inpGhostAlpha').oninput = (e) => {
  state.ghostOpacity = Number(e.target.value);
  document.getElementById('valGhostAlpha').textContent = state.ghostOpacity.toFixed(2);
  refreshVisualState();
};

// Material Texture vs Clay Mode
document.getElementById('btnMaterialMode').onclick = () => {
  state.clayMode = !state.clayMode;
  updateToggleLabel('lblMaterialMode', true, state.clayMode ? 'Đất sét trắng' : 'Màu gốc của tệp', '');
  document.getElementById('claySub').classList.toggle('hidden', !state.clayMode);
  refreshVisualState();
};
document.getElementById('inpClayColor').oninput = (e) => {
  state.clayColor = e.target.value;
  refreshVisualState();
};

// Selection Mode
document.getElementById('btnSelectMode').onclick = () => {
  state.multiSelect = !state.multiSelect;
  updateToggleLabel('lblSelectMode', true, state.multiSelect ? 'Đa cấu kiện' : 'Đơn lẻ', '');
};

// Explode Slider, One-Click Smooth Assembly / Disassembly & Auto Loop
document.getElementById('inpExplode').oninput = (e) => {
  if (state.build.active) exitBuildMode(false);
  state.playingExplode = false;
  explodeTween = null;
  document.getElementById('btnPlayExplode').textContent = '▶ Tự động diễn hoạt Tháo ⇄ Lắp';
  applyExplode(Number(e.target.value) / 100);
};
document.getElementById('btnResetExplode').onclick = () => {
  tweenExplodeTo(0, 760);
};
document.getElementById('btnStepExplode').onclick = () => {
  const target = state.explode < 0.60 ? 0.68 : (state.explode < 0.95 ? 1.0 : 0.68);
  tweenExplodeTo(target, 820);
};
document.getElementById('btnDockAssemble').onclick = () => {
  tweenExplodeTo(0, 760);
};
document.getElementById('btnDockExplode').onclick = () => {
  const target = state.explode < 0.60 ? 0.68 : (state.explode < 0.95 ? 1.0 : 0.68);
  tweenExplodeTo(target, 820);
};
document.getElementById('btnDockShowAll').onclick = () => {
  restoreFullAssembledFrame(false);
};
document.getElementById('btnInfoAssembleToggle').onclick = () => {
  if (state.explode > 0.01) {
    tweenExplodeTo(0, 760);
  } else {
    tweenExplodeTo(0.68, 820);
  }
};
document.getElementById('btnPlayExplode').onclick = () => {
  if (state.build.active) exitBuildMode(false);
  explodeTween = null;
  state.playingExplode = !state.playingExplode;
  if (state.playingExplode && state.explode >= 0.99) state.explodeDir = -1;
  if (state.playingExplode && state.explode <= 0.01) state.explodeDir = 1;
  document.getElementById('btnPlayExplode').textContent = state.playingExplode
    ? '⏸ Tạm dừng diễn hoạt'
    : '▶ Tự động diễn hoạt Tháo ⇄ Lắp';
};

// Keyboard shortcut: 'G' toggles smooth Assemble (0%) <-> Explode (68%), 'Escape' restores full frame
window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
  if (state.build.active && (e.key === ' ' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    if (e.key === ' ' && e.target?.tagName === 'BUTTON') return; // để nút đang được chọn tự xử lý phím cách
    e.preventDefault();
    if (e.key === ' ') toggleBuildPlay();
    else document.getElementById(e.key === 'ArrowLeft' ? 'btnBuildPrev' : 'btnBuildNext').click();
    return;
  }
  if (e.key === 'g' || e.key === 'G') {
    tweenExplodeTo(state.explode > 0.01 ? 0 : 0.68, 780);
  } else if (e.key === 'Escape') {
    if (!document.getElementById('modalBackdrop').classList.contains('hidden')) {
      document.getElementById('modalBackdrop').classList.add('hidden');
    } else {
      state.selectedIds.clear();
      state.activeCardId = null;
      state.isolate = false;
      updateToggleLabel('lblIsolate', false);
      highlightActiveCard();
      refreshVisualState();
    }
  }
});

// GPU Section Cut
document.getElementById('selSectionMode').onchange = (e) => {
  state.sectionMode = e.target.value;
  state.sectionOffset = 0;
  document.getElementById('inpSectionOffset').value = '0';
  document.getElementById('valSectionOffset').textContent = '0.00m';
  document.getElementById('sectionOffsetRow').classList.toggle('hidden', state.sectionMode === 'none');
  syncClippingPlanes();
  refreshVisualState();
};
document.getElementById('inpSectionOffset').oninput = (e) => {
  state.sectionOffset = Number(e.target.value);
  document.getElementById('valSectionOffset').textContent = `${state.sectionOffset >= 0 ? '+' : ''}${state.sectionOffset.toFixed(2)}m`;
  syncClippingPlanes();
};

// Category Filter Menu
document.getElementById('btnToggleFilter').onclick = () => {
  document.getElementById('filterMenu').classList.toggle('hidden');
};
document.getElementById('btnClearSelection').onclick = () => {
  state.selectedIds.clear();
  state.activeCardId = null;
  state.isolate = false;
  updateToggleLabel('lblIsolate', false);
  highlightActiveCard();
  refreshVisualState();
};

// Bottom Carousel Arrows
document.getElementById('btnPrevCards').onclick = () => setSwiperPage(state.swiperIndex - 1);
document.getElementById('btnNextCards').onclick = () => setSwiperPage(state.swiperIndex + 1);

// Window Resize
window.addEventListener('resize', () => {
  const w = viewport.clientWidth;
  const h = Math.max(1, viewport.clientHeight);
  const asp = w / h;

  perspCam.aspect = asp;
  const fit = viewFit();
  perspCam.fov = fit.fov;
  perspCam.updateProjectionMatrix();
  // Màn hình đổi tỉ lệ (xoay điện thoại, thu hẹp cửa sổ): giữ nguyên hướng nhìn, chỉ chỉnh khoảng cách
  // để mô hình vẫn vừa khung. Không làm việc này thì xoay ngang xong mô hình bé hẳn đi.
  if (Math.abs(fit.k - lastFitK) > 0.01) {
    const scale = fit.k / lastFitK;
    perspCam.position.sub(controls.target).multiplyScalar(scale).add(controls.target);
    if (camTween) camTween.toPos.sub(camTween.toTarget).multiplyScalar(scale).add(camTween.toTarget);
    lastFitK = fit.k;
  }

  orthoCam.left = (-orthoFrustumH * asp) / 2;
  orthoCam.right = (orthoFrustumH * asp) / 2;
  orthoCam.top = orthoFrustumH / 2;
  orthoCam.bottom = -orthoFrustumH / 2;
  syncCameraViewOffset();

  renderer.setSize(w, h);
  composer.setSize(w, h);
  outlinePass.setSize(w, h);
  if (state.modelInfo) setSwiperPage(state.swiperIndex);
  requestRender(3);
});

// ============================================================================
// 11. RENDER LOOP
// ============================================================================
/** Chuyển sang mức chất lượng thứ i của chế độ nhẹ (0 = cao nhất). */
function applyTier(i) {
  gfx.tier = Math.max(0, Math.min(GFX_TIERS.length - 1, i));
  const t = GFX_TIERS[gfx.tier];
  gfx.edges = t.edges;
  gfx.shadows = t.shadows;
  const pr = Math.min(window.devicePixelRatio || 1, t.dpr);
  renderer.setPixelRatio(pr);
  renderer.setSize(viewport.clientWidth, viewport.clientHeight);
  composer.setPixelRatio(pr);
  edgeGain = Math.max(1, Math.min(2, pr));
  if (batch.ready) batch.edgeMat.opacity = edgeOp(0.3);
  keyLight.castShadow = t.shadows;
  groundPlane.visible = t.shadows;
  try { sessionStorage.setItem(TIER_KEY, String(gfx.tier)); } catch { /* không nhớ được thì thôi */ }
  gfx.hold = 90;
  gfx.n = 0;
  gfx.sum = 0;
  refreshVisualState();
}

/** Đo tốc độ vẽ khi đang vẽ liên tục; trung bình chậm hơn khoảng 24 khung hình/giây thì hạ một mức chất lượng.
 *  Ngưỡng để dưới 30 khung hình/giây: điện thoại bật tiết kiệm pin thường chỉ cho trang vẽ 30 khung hình/giây,
 *  không được coi đó là máy yếu. */
function measureFrame(now) {
  if (!LITE) return;
  const dt = now - gfx.last;
  gfx.last = now;
  if (dt <= 0 || dt > 250) return; // khung đầu sau lúc đứng yên, hoặc trang vừa được mở lại
  if (batch.mode === 'off') { // tách rời / tách độc lập vốn nặng (vẽ riêng từng cấu kiện): không lấy làm căn cứ hạ chất lượng
    gfx.n = 0;
    gfx.sum = 0;
    return;
  }
  if (gfx.hold > 0) { // bỏ qua các khung ngay sau khi nạp / đổi mức (còn đang biên dịch, dựng bóng)
    gfx.hold--;
    return;
  }
  gfx.sum += dt;
  if (++gfx.n < 45) return;
  const avg = gfx.sum / gfx.n;
  gfx.n = 0;
  gfx.sum = 0;
  if (avg > 42 && gfx.tier < GFX_TIERS.length - 1) applyTier(gfx.tier + 1);
}

function animate(now) {
  requestAnimationFrame(animate);

  if (camTween) {
    const u = Math.min(1, (now - camTween.t0) / camTween.dur);
    const ease = 1 - Math.pow(1 - u, 3);
    controls.target.lerpVectors(camTween.fromTarget, camTween.toTarget, ease);
    activeCam.position.lerpVectors(camTween.fromPos, camTween.toPos, ease);
    if (u >= 1) camTween = null;
  } else if (state.autoRotate && !state.isOrtho) {
    const off = activeCam.position.clone().sub(controls.target);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.0035);
    activeCam.position.copy(controls.target).add(off);
  }

  if (explodeTween) {
    const u = Math.min(1, (now - explodeTween.t0) / explodeTween.dur);
    const ease = 1 - Math.pow(1 - u, 3);
    const cur = explodeTween.from + (explodeTween.to - explodeTween.from) * ease;
    applyExplode(cur);
    if (u >= 1) explodeTween = null;
  } else if (state.playingExplode) {
    let next = state.explode + state.explodeDir * 0.0045;
    if (next >= 1) {
      next = 1;
      state.explodeDir = -1;
    } else if (next <= 0) {
      next = 0;
      state.explodeDir = 1;
    }
    applyExplode(next);
  }

  // Diễn hoạt quy trình lắp dựng: tiến thời gian theo đồng hồ thật, không theo số khung hình
  const b = state.build;
  if (b.active && b.playing) {
    const dt = Math.min(0.1, Math.max(0, (now - (b.lastNow || now)) / 1000));
    b.t += dt * b.speed;
    if (b.t >= b.asm.duration) {
      b.t = b.asm.duration;
      b.playing = false;
    }
    applyBuildPose();
  }
  b.lastNow = now;

  const moved = controls.update();
  const busy = !!camTween || !!explodeTween || state.playingExplode || (b.active && b.playing) || (state.autoRotate && !state.isOrtho);
  if (shadowDirty) requestRender();
  if (!moved && !busy && renderFrames <= 0) {
    gfx.last = 0; // đứng yên: không vẽ lại (đỡ nóng máy, đỡ hao pin), cũng không tính vào phép đo tốc độ
    return;
  }
  if (renderFrames > 0) renderFrames--;
  const settled = !moved && !busy;
  if (!settled) renderFrames = Math.max(renderFrames, 1); // hết chuyển động thì vẽ thêm một khung đứng yên
  if (batch.ready) {
    // chế độ nhẹ, mô hình đang tách rời: lúc chuyển động bỏ lớp nét cạnh của cấu kiện vẽ riêng cho mượt
    if (batch.mode === 'off' && !settled) activeCam.layers.disable(EDGE_LAYER);
    else activeCam.layers.enable(EDGE_LAYER);
  }
  if (shadowDirty) {
    renderer.shadowMap.needsUpdate = gfx.shadows;
    shadowDirty = false;
  }
  if (LITE && outlinePass.selectedObjects.length === 0) renderer.render(scene, activeCam);
  else composer.render();
  measureFrame(now);
}

// Mọi thao tác của người xem đều có thể đổi hình trên màn hình: vẽ lại vài khung sau mỗi thao tác
for (const ev of ['pointerdown', 'pointerup', 'click', 'input', 'change', 'keydown', 'wheel']) {
  window.addEventListener(ev, () => requestRender(3), { capture: true, passive: true });
}
// quay lại trang sau khi chuyển ứng dụng: một số điện thoại xoá hình trên khung vẽ
for (const ev of ['pageshow', 'focus']) window.addEventListener(ev, () => requestRender(4));
document.addEventListener('visibilitychange', () => requestRender(4));
// Điện thoại hay thu hồi bộ nhớ đồ hoạ khi trang nằm nền (chuyển ứng dụng, tắt màn hình, thiếu bộ nhớ). Lúc được cấp lại,
// three tự nạp lại mô hình từ dữ liệu gốc; khối gộp và bóng đổ phải dựng lại ở đây, rồi vẽ lại.
canvas.addEventListener('webglcontextrestored', () => {
  refillBatch();
  shadowDirty = true;
  requestRender(6);
});

// Nút đổi chế độ đồ hoạ (phải nạp lại trang vì bóng đổ và nét cạnh được dựng lúc nạp mô hình)
{
  const btn = document.getElementById('btnGfx');
  if (btn) {
    const lbl = document.getElementById('lblGfx');
    lbl.textContent = LITE ? 'Tối ưu điện thoại' : 'Đầy đủ';
    lbl.className = LITE ? 'state-off' : 'state-on';
    btn.onclick = () => {
      try {
        localStorage.setItem(GFX_KEY, LITE ? 'full' : 'lite');
        sessionStorage.removeItem(TIER_KEY); // đo lại mức chất lượng từ đầu
      } catch { /* không lưu được thì thôi */ }
      location.reload();
    };
  }
  updateToggleLabel('lblOutline', state.outlineEnabled);
  document.getElementById('outlineSub').classList.toggle('hidden', !state.outlineEnabled);
}
// ---- Chế độ phóng to (điện thoại): ẩn thanh tiêu đề, vào toàn màn hình và khoá hướng nằm ngang nếu trình duyệt cho phép ----
const immersive = { on: false };
function updateRotateHint() {
  const portrait = window.innerHeight > window.innerWidth;
  document.getElementById('rotateHint').classList.toggle('hidden', !(immersive.on && portrait));
}
async function setImmersive(on) {
  immersive.on = on;
  document.body.classList.toggle('immersive', on);
  const btn = document.getElementById('btnImmersive');
  btn.textContent = on ? '✕ Thu nhỏ' : '⛶ Phóng to';
  btn.classList.toggle('on', on);
  if (on) {
    // Android: toàn màn hình rồi khoá ngang. iPhone không cho trang web làm hai việc này,
    // khi đó chỉ ẩn thanh tiêu đề và nhắc người xem tự xoay máy.
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      }
    } catch { /* không vào được toàn màn hình */ }
    try {
      if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
    } catch { /* không khoá được hướng */ }
  } else {
    try { screen.orientation?.unlock?.(); } catch { /* bỏ qua */ }
    try { if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* bỏ qua */ }
  }
  updateRotateHint();
  window.dispatchEvent(new Event('resize'));
}
document.getElementById('btnImmersive').onclick = () => setImmersive(!immersive.on);
// người xem thoát toàn màn hình bằng nút Back / vuốt: trả giao diện về bình thường
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && immersive.on) setImmersive(false);
});
window.addEventListener('resize', updateRotateHint);

// Màn hình hẹp: chạm vào phần thuyết minh để mở / thu gọn căn cứ và mô tả của bước
document.querySelector('.build-caption').addEventListener('click', () => {
  if (!isCompact()) return;
  buildEls.panel.classList.toggle('cap-open');
  syncCameraViewOffset();
});

// ---- Trình đơn của bản điện thoại ----
// Trên điện thoại khung nhìn chỉ còn mô hình và nút chính; mọi bảng phụ mở từ một trình đơn.
const ICON_FULLSCREEN = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
function openPhoneMenu() {
  const items = [
    ['build', '▶️', `Quy trình lắp ghép ${state.build.asm.steps.length} bước`],
    ['explode', '🔧', state.explode > 0.01 ? 'Ghép khít lại' : 'Tách rời xem mộng'],
    ['cards', '📖', 'Thuyết minh kết cấu'],
    ['photos', '🖼️', 'Tư liệu thực địa'],
    ['specs', '📐', 'Thông số & hệ cos'],
    ['accuracy', '✅', 'Độ chính xác'],
    ['guide', '❓', 'Hướng dẫn thao tác'],
    ['settings', '⚙️', 'Thiết lập hiển thị'],
    // iPhone không cho trang web vào toàn màn hình nên ở đó không có mục này
    ...(document.documentElement.requestFullscreen ? [['fullscreen', ICON_FULLSCREEN, immersive.on ? 'Thoát toàn màn hình' : 'Toàn màn hình']] : []),
    ['license', '©️', 'Bản quyền & giấy phép'],
  ];
  openModal('Trình đơn', `<div class="menu-grid">${items.map(([key, icon, label]) => `<button type="button" class="menu-item" data-menu="${key}"><span class="menu-ico">${icon}</span><span>${label}</span></button>`).join('')}</div>`);
}
function openCardsList() {
  const cards = state.modelInfo.scholarlyCards;
  openModal('Thuyết minh kết cấu', `<p class="menu-lead">Chạm một mục để làm nổi các cấu kiện liên quan trên mô hình.</p><div class="menu-list">${cards.map((sc, i) => `<button type="button" class="menu-card" data-card="${sc.id}"><strong>${i + 1}. ${sc.title}</strong><span>${sc.quote}</span></button>`).join('')}</div>`);
}
document.getElementById('btnPhoneMenu').onclick = openPhoneMenu;
document.getElementById('modalBody').addEventListener('click', (e) => {
  const item = e.target.closest('[data-menu], [data-card]');
  if (!item) return;
  const close = () => document.getElementById('modalBackdrop').classList.add('hidden');
  if (item.dataset.card) {
    close();
    if (state.build.active) exitBuildMode(false);
    document.querySelector(`.scholar-card[data-card-id="${item.dataset.card}"]`)?.click();
    return;
  }
  switch (item.dataset.menu) {
    case 'build': close(); enterBuildMode(); break;
    case 'explode': close(); tweenExplodeTo(state.explode > 0.01 ? 0 : 0.68, 820); break;
    case 'cards': openCardsList(); break;
    case 'photos': close(); document.getElementById('btnToggleRight').click(); break;
    case 'specs': document.getElementById('btnThuocTam').click(); break;
    case 'accuracy': openAccuracy(); break;
    case 'guide': document.getElementById('btnGuideTop').click(); break;
    case 'settings': close(); document.getElementById('btnToggleLeft').click(); break;
    case 'fullscreen': close(); setImmersive(!immersive.on); break;
    case 'license': openLicense(); break;
    default: break;
  }
});

// Lời nhắc cử chỉ cho người mới mở trang trên điện thoại: tắt khi họ chạm vào mô hình
{
  const hint = document.getElementById('gestureHint');
  const hide = () => hint.classList.add('gone');
  canvas.addEventListener('pointerdown', hide, { once: true });
  setTimeout(hide, 9000);
}

initApp().then(() => {
  // màn hình hẹp: bảng thiết lập là ngăn kéo, mặc định gấp lại
  if (isCompact()) document.getElementById('btnCollapseLeft').click();
  requestAnimationFrame(animate);
});

// Móc gỡ lỗi: xem trạng thái từ bảng điều khiển của trình duyệt (window.__dmt)
window.__dmt = { state, renderer, scene, controls, composer, seekBuildTime, enterBuildMode, exitBuildMode, tweenCameraTo, THREE, gfx, batch, applyTier, LITE };
