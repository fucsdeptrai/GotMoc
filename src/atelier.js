import * as Three from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { retryAssetLoad } from "./retryAssetLoad";
import { showcaseAsset } from "./showcaseAsset";

const SOLES = [
  {
    name: "Re:Play", slug: "re-play",
    profile: "Phom đế xuồng hiện đại, bo góc trẻ trung (5cm), tôn dáng nhưng vẫn êm chân.",
    styling: "Lý tưởng cho phong cách Streetwear, quần cargo hoặc chân váy ngắn năng động."
  },
  {
    name: "Wabi", slug: "wabi",
    profile: "Gỗ nâu trầm tối giản, gót thấp vững chãi (3cm), giữ trọn vân gỗ mộc tự nhiên.",
    styling: "Hợp diện cùng quần ống rộng linen, váy midi dáng suông dạo phố hằng ngày."
  },
  {
    name: "Sabi", slug: "sabi",
    profile: "Đế gỗ tông sáng thanh thoát (4cm), bề mặt xử lý mờ mịn mang nét thiền tĩnh.",
    styling: "Phối đẹp với áo sơ mi oversized, quần culottes hoặc trang phục tối giản."
  },
  {
    name: "Uy Linh Mộc", slug: "uy-linh-moc",
    profile: "Dáng đế cao tôn dáng (6cm) với đường vát sắc sảo, lấy cảm hứng từ nét đẹp truyền thống.",
    styling: "Tôn vinh áo dài cách tân, đầm lụa hoặc trang phục dự tiệc trang nhã."
  },
  {
    name: "Uyển Mộc", slug: "uyen-moc",
    profile: "Đường cong đế mềm mại ôm trọn lòng bàn chân (4.5cm), tạo bước đi uyển chuyển.",
    styling: "Phù hợp phong cách Smart-casual, đầm hoa nhẹ nhàng hoặc set đồ công sở."
  }
];
const STRAPS = [
  {
    name: "Gấm hoàng gia", color: "#CBAA73", roughness: .55, pattern: "brocade",
    surface: "Dệt hoa văn nổi sang trọng, bắt sáng nhẹ và đứng phom quai.",
    accessory: "khuyên tai ánh vàng"
  },
  {
    name: "Denim tái chế viền tưa", color: "#34516F", roughness: .92, pattern: "denim",
    surface: "Sợi denim dày dặn, xử lý tưa viền thủ công tạo nét bụi bặm, cá tính.",
    accessory: "túi đeo chéo vải trơn"
  },
  {
    name: "Da lộn cut-out", color: "#BC9070", roughness: .96, pattern: "suede",
    surface: "Bề mặt mịn lì êm ái, đường cắt thoáng khí ôm nhẹ mu bàn chân.",
    accessory: "túi nhỏ tông đất"
  },
  {
    name: "Dây nịt Y2K", color: "#302B2A", roughness: .48, pattern: "belt",
    surface: "Bản quai cá tính kèm chi tiết khóa kim loại, dễ điều chỉnh độ ôm.",
    accessory: "vòng tay ánh bạc"
  },
  {
    name: "Vải lanh", color: "#D8C7A2", roughness: .89, pattern: "linen",
    surface: "Sợi tự nhiên thoáng mát, thấm hút tốt, mang lại cảm giác nhẹ bẫng.",
    accessory: "túi cói tông sáng"
  },
  {
    name: "Canvas cotton", color: "#68734D", roughness: .94, pattern: "canvas",
    surface: "Vải bố dệt chắc chắn, bền bỉ và giữ màu tốt khi sử dụng hằng ngày.",
    accessory: "túi tote màu kem"
  },
  {
    name: "Da trơn", color: "#743C30", roughness: .38, pattern: "leather",
    surface: "Bề mặt mịn màng, dễ lau chùi, tạo vẻ ngoài chỉn chu và hiện đại.",
    accessory: "túi da phom cứng"
  },
  {
    name: "Vải thổ cẩm", color: "#563951", roughness: .88, pattern: "woven",
    surface: "Họa tiết dệt thủ công giàu bản sắc, tạo điểm nhấn nghệ thuật nổi bật.",
    accessory: "phụ kiện trơn cùng tông"
  }
];

function initAtelier(stage) {
  const state = { sole: 0, strap: 0 };
  const summary = document.getElementById("atSum");
  const soleSpec = document.getElementById("atSoleSpec");
  const strapSpec = document.getElementById("atStrapSpec");
  const stylingSpec = document.getElementById("atStylingSpec");
  let updatePreview = () => {};

  function updateConfiguration(key) {
    const sole = SOLES[state.sole];
    const strap = STRAPS[state.strap];
    summary.textContent = `Đế ${sole.name} · Quai ${strap.name}`;
    if (key !== "strap") soleSpec.textContent = sole.profile;
    if (key !== "sole") strapSpec.textContent = strap.surface;
    stylingSpec.textContent = `${sole.styling} Thêm ${strap.accessory}.`;
    updatePreview(key);
  }

  function picker(id, options, key) {
    const container = document.getElementById(id);
    const buttons = options.map(({ name, color }, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = name;
      button.setAttribute("aria-pressed", String(index === 0));
      if (color) button.style.setProperty("--c", color);
      button.addEventListener("click", () => {
        state[key] = index;
        buttons.forEach(option => option.setAttribute("aria-pressed", String(option === button)));
        updateConfiguration(key);
      });
      return button;
    });
    container.replaceChildren(...buttons);
  }

  picker("atSoles", SOLES, "sole");
  picker("swStrap", STRAPS, "strap");
  updateConfiguration();

  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  document.getElementById("atSend").addEventListener("click", () => {
    const form = document.getElementById("draft-form");
    form.elements.idea.value = "Thiết kế từ Xưởng Thử Đồ 360°: " + summary.textContent;
    form.scrollIntoView({ behavior: motion.matches ? "auto" : "smooth", block: "start" });
    form.elements.idea.focus({ preventScroll: true });
  });

  let renderer;
  try {
    renderer = new Three.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    stage.classList.add("nogl");
    return;
  }
  const tryOn = document.getElementById("atTryOn");
  let transferring = false;
  function syncTryOn() {
    tryOn.disabled = transferring || stage.hasAttribute("aria-busy") || !stage.classList.contains("ready") || stage.classList.contains("nogl");
  }
  updatePreview = createPreview(stage, state, renderer, motion, syncTryOn);
  bindTryOn(tryOn, updatePreview.capture, busy => {
    transferring = busy;
    syncTryOn();
  });
  updatePreview("sole");
}

function bindTryOn(button, capture, setBusy) {
  const destination = new URL("/thu-guoc?tu=xuong", "https://the-gu.vercel.app");
  const status = document.getElementById("atTryOnStatus");
  const download = document.getElementById("atTryOnDownload");
  let downloadUrl;

  function showStatus(text) {
    status.textContent = text;
    status.hidden = !text;
  }

  button.addEventListener("click", () => {
    setBusy(true);
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    download.hidden = true;
    download.removeAttribute("href");
    showStatus("Đang chụp và chuyển ảnh sang The Gu…");
    const tab = window.open(destination.href, "_blank");
    const image = capture();
    let timer;
    let sent = false;
    let finished = false;

    function stop() {
      finished = true;
      clearTimeout(timer);
      window.removeEventListener("message", receive);
      setBusy(false);
    }

    async function fallback() {
      if (finished) return;
      stop();
      const blob = await image.catch(() => null);
      if (!blob) {
        showStatus("Chưa chụp được mẫu guốc. Hãy tải lại Xưởng rồi thử lại.");
        return;
      }
      downloadUrl = URL.createObjectURL(blob);
      download.href = downloadUrl;
      download.hidden = false;
      showStatus("Chưa chuyển được ảnh. Bạn có thể tải ảnh rồi chọn ảnh trong Thử guốc AI.");
    }

    async function receive(event) {
      if (event.origin !== destination.origin || event.source !== tab) return;
      if (event.data?.type === "the-gu:atelier:ready" && !sent) {
        sent = true;
        const blob = await image.catch(() => null);
        if (finished || !blob) return;
        tab.postMessage({ type: "the-gu:atelier:image", image: blob }, destination.origin);
      }
      if (event.data?.type === "the-gu:atelier:received" && sent) {
        stop();
        showStatus("Đã chuyển ảnh sang The Gu.");
      }
      if (event.data?.type === "the-gu:atelier:error") void fallback();
    }

    if (!tab) {
      void fallback();
      return;
    }
    window.addEventListener("message", receive);
    timer = window.setTimeout(() => void fallback(), 25_000);
    void image.catch(() => { tab.close(); void fallback(); });
  });
}

function canvasTexture(renderer, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const texture = new Three.CanvasTexture(canvas);
  texture.colorSpace = Three.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

function drawStrap(texture, { color, pattern }) {
  const { width, height } = texture.image;
  const ctx = texture.image.getContext("2d");
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);

  // Give every strap the same deterministic fabric grain.
  let seed = 3;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 5000; i++) {
    ctx.fillStyle = random() < .5 ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.08)";
    ctx.fillRect(random() * width, random() * height, 2, 2);
  }

  if (pattern === "brocade") {
    ctx.strokeStyle = "#F0D29D";
    ctx.lineWidth = 2;
    for (let row = 0; row < 4; row++) {
      for (let column = 0; column < 10; column++) {
        ctx.beginPath();
        ctx.ellipse(column * 104 + (row % 2) * 52, row * 125 + 50, 26, 12, Math.PI / 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (pattern === "denim") {
    ctx.strokeStyle = "#7891AA";
    ctx.lineWidth = 2;
    for (let thread = -height; thread < width; thread += 8) {
      ctx.beginPath();
      ctx.moveTo(thread, 0);
      ctx.lineTo(thread + height, height);
      ctx.stroke();
    }
    ctx.strokeStyle = "#C9A16D";
    ctx.lineWidth = 5;
    ctx.setLineDash([7, 6]);
    ctx.strokeRect(14, 14, width - 28, height - 28);
    ctx.setLineDash([]);
  } else if (pattern === "belt") {
    ctx.strokeStyle = "#C8BAB0";
    ctx.lineWidth = 16;
    ctx.strokeRect(width * .43, height * .28, width * .14, height * .44);
    ctx.strokeStyle = "#968B84";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(width * .45, height * .51);
    ctx.lineTo(width * .54, height * .51);
    ctx.stroke();
  } else if (pattern === "linen") {
    ctx.fillStyle = "rgba(107, 85, 57, .18)";
    for (let x = 0; x < width; x += 7) ctx.fillRect(x, 0, 2, height);
    ctx.fillStyle = "rgba(255, 245, 219, .52)";
    for (let y = 0; y < height; y += 9) ctx.fillRect(0, y, width, 2);
  } else if (pattern === "canvas") {
    ctx.fillStyle = "#87946B";
    for (let row = 0; row * 9 < height; row++) {
      const offset = row % 2 * 7;
      for (let x = offset; x < width; x += 14) ctx.fillRect(x, row * 9, 8, 3);
    }
  } else if (pattern === "leather") {
    ctx.strokeStyle = "#C3876E";
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 5]);
    ctx.strokeRect(18, 23, width - 36, height - 46);
    ctx.setLineDash([]);
  } else if (pattern === "woven") {
    ctx.fillStyle = "#A65062";
    ctx.fillRect(0, height * .12, width, height * .13);
    ctx.fillRect(0, height * .75, width, height * .13);
    ctx.strokeStyle = "#E8B270";
    ctx.lineWidth = 6;
    for (let x = 0; x <= width; x += 96) {
      const y = height / 2;
      ctx.beginPath();
      ctx.moveTo(x - 40, y);
      ctx.lineTo(x, y - 76);
      ctx.lineTo(x + 40, y);
      ctx.lineTo(x, y + 76);
      ctx.closePath();
      ctx.stroke();
    }
  }

  const edge = ctx.createLinearGradient(0, 0, 0, height);
  edge.addColorStop(0, "rgba(0,0,0,.25)");
  edge.addColorStop(.12, "rgba(0,0,0,0)");
  edge.addColorStop(.88, "rgba(0,0,0,0)");
  edge.addColorStop(1, "rgba(0,0,0,.25)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, width, height);

  if (pattern === "suede") {
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    for (let petal = -2; petal <= 2; petal++) {
      ctx.beginPath();
      ctx.ellipse(width * .5 + petal * 54, height * .5 + Math.abs(petal) * 12, 22, 68, petal * .38, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  texture.needsUpdate = true;
}

function fitStrap(sole, clothMaterial, trimMaterial) {
  const bounds = new Three.Box3().setFromObject(sole, true);
  const ray = new Three.Raycaster();
  ray.ray.direction.set(0, -1, 0);
  const width = Math.max(Math.abs(bounds.min.z), Math.abs(bounds.max.z));

  function soleHeight(x, z) {
    ray.ray.origin.set(x, bounds.max.y + 1, z);
    return ray.intersectObject(sole, false)[0]?.point.y;
  }

  function strapAnchor(x, sign) {
    let inner = 0;
    let outer = width + .1;
    for (let i = 0; i < 8; i++) {
      const middle = (inner + outer) / 2;
      if (soleHeight(x, sign * middle) === undefined) outer = middle;
      else inner = middle;
    }
    const z = sign * Math.max(0, inner - .17);
    const top = soleHeight(x, z);
    if (top === undefined) throw new Error("Không tìm được điểm gắn quai trên đế.");
    return { z, y: top - .07 };
  }

  const rows = 16;
  const columns = 40;
  const positions = [];
  const uvs = [];
  const faces = [];
  const edges = [[], []];
  for (let row = 0; row <= rows; row++) {
    const u = row / rows;
    const x = Three.MathUtils.lerp(bounds.min.x, bounds.max.x, .60 + u * .24);
    const left = strapAnchor(x, -1);
    const right = strapAnchor(x, 1);
    const archHeight = (right.z - left.z) * .53;
    for (let column = 0; column <= columns; column++) {
      const v = column / columns;
      const angle = Math.PI * v;
      const rise = Math.sin(angle);
      const cross = (1 - Math.cos(angle)) / 2;
      const point = new Three.Vector3(
        x + .48 * rise,
        Three.MathUtils.lerp(left.y, right.y, cross) + archHeight * rise,
        Three.MathUtils.lerp(left.z, right.z, cross)
      );
      positions.push(point.x, point.y, point.z);
      uvs.push(v, 1 - u);
      if (row === 0) edges[0].push(point);
      if (row === rows) edges[1].push(point);
      if (row < rows && column < columns) {
        const a = row * (columns + 1) + column;
        const b = a + columns + 1;
        faces.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geometry = new Three.BufferGeometry();
  geometry.setAttribute("position", new Three.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Three.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const strap = new Three.Group();
  strap.add(new Three.Mesh(geometry, clothMaterial));
  for (const edge of edges) {
    const trim = new Three.TubeGeometry(new Three.CatmullRomCurve3(edge), columns, .095, 6, false);
    strap.add(new Three.Mesh(trim, trimMaterial));
  }
  return strap;
}

async function loadPair(loader, slug, clothMaterial, trimMaterial) {
  await loadLocalShowcaseAssets();
  const file = slug + ".glb";
  const { scene } = await loader.loadAsync(showcaseAsset(file));
  let sole, heelPad;
  scene.traverse(object => {
    const name = object.userData.name ?? "";
    if (!object.isMesh) return;
    if (name.startsWith("01 · Đế gỗ")) sole = object;
    if (name.startsWith("04 · Miếng lót đế gót")) heelPad = object;
  });
  if (!sole) throw new Error("Thiếu đế của mẫu " + slug);

  // Use the sole's own transform, without the original pair's display pose.
  const right = new Three.Group();
  const rightSole = sole.clone();
  right.add(rightSole);
  if (heelPad) right.add(heelPad.clone());
  const floor = new Three.Box3().setFromObject(right, true).min.y;
  right.add(fitStrap(rightSole, clothMaterial, trimMaterial));
  const left = right.clone(true);
  right.position.set(-1.2, -floor, -5.25);
  right.rotation.y = .1;
  left.scale.z = -1;
  left.position.set(1.2, -floor, 5.25);
  left.rotation.y = -.1;

  const pair = new Three.Group();
  pair.add(right, left);
  pair.traverse(object => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  return { pair, bounds: new Three.Box3().setFromObject(pair, true).getBoundingSphere(new Three.Sphere()) };
}

function createPreview(stage, state, renderer, motion, syncTryOn) {
  const scene = new Three.Scene();
  const camera = new Three.PerspectiveCamera(30, 1, .5, 500);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  retryAssetLoad(loader);
  const pairs = new Map();
  const display = new Three.Group();
  const framing = new Three.Sphere(new Three.Vector3(0, 3.5, 0), 19);

  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.toneMapping = Three.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = Three.PCFSoftShadowMap;
  stage.prepend(renderer.domElement);
  renderer.domElement.addEventListener("webglcontextlost", () => {
    stage.classList.remove("ready");
    stage.classList.add("nogl");
    syncTryOn();
  }, { once: true });

  const key = new Three.DirectionalLight(0xfff0de, 2.1);
  key.position.set(-20, 40, 24);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -29, right: 29, top: 29, bottom: -29, near: 1, far: 135 });
  key.shadow.normalBias = .025;
  const rim = new Three.DirectionalLight(0xffe8d7, 1.1);
  rim.position.set(26, 16, -30);
  const ground = new Three.Mesh(new Three.PlaneGeometry(300, 300), new Three.ShadowMaterial({ opacity: .22 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.07;
  ground.receiveShadow = true;
  scene.add(new Three.HemisphereLight(0xfff6e9, 0xb8a18b, 1.8), key, rim, ground, display);

  const strapTextures = STRAPS.map(strap => {
    const texture = canvasTexture(renderer, 1024, 512);
    drawStrap(texture, strap);
    return texture;
  });
  const clothMaterial = new Three.MeshStandardMaterial({ map: strapTextures[0], alphaTest: .5, side: Three.DoubleSide });
  const trimMaterial = new Three.MeshStandardMaterial({ roughness: .55 });

  let selectedRequest = 0;
  let dirty = true;
  function preparePair(slug) {
    if (!pairs.has(slug)) {
      pairs.set(slug, loadPair(loader, slug, clothMaterial, trimMaterial).catch(error => {
        pairs.delete(slug);
        throw error;
      }));
    }
    return pairs.get(slug);
  }

  for (const { slug } of SOLES) {
    preparePair(slug).catch(() => {});
  }

  async function selectSole() {
    const { slug } = SOLES[state.sole];
    const request = ++selectedRequest;
    stage.classList.remove("nogl");
    stage.setAttribute("aria-busy", "true");
    syncTryOn();
    try {
      const { pair, bounds } = await preparePair(slug);
      if (request !== selectedRequest) return;
      display.clear();
      display.add(pair);
      framing.copy(bounds);
      display.visible = true;
      dirty = true;
      stage.classList.add("ready");
    } catch (error) {
      if (request !== selectedRequest) return;
      console.error(error);
      stage.classList.add("nogl");
    } finally {
      if (request === selectedRequest) {
        stage.removeAttribute("aria-busy");
        syncTryOn();
      }
    }
  }

  function updateStrap() {
    const strap = STRAPS[state.strap];
    clothMaterial.map = strapTextures[state.strap];
    clothMaterial.roughness = strap.roughness;
    trimMaterial.color.set(strap.color).multiplyScalar(.68);
  }
  updateStrap();

  let yaw = .55, pitch = .62, velocityYaw = 0, velocityPitch = 0;
  let pointer = null, lastX = 0, lastY = 0, idle = 0;
  let visible = false;
  function size() {
    const width = stage.clientWidth, height = stage.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  size();
  if (window.ResizeObserver) new ResizeObserver(size).observe(stage);
  else window.addEventListener("resize", size);

  const canvas = renderer.domElement;
  canvas.style.touchAction = "pan-y";
  canvas.addEventListener("pointerdown", event => {
    pointer = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(pointer);
  });
  canvas.addEventListener("pointermove", event => {
    if (event.pointerId !== pointer) return;
    velocityYaw = -(event.clientX - lastX) * .008;
    velocityPitch = (event.clientY - lastY) * .005;
    lastX = event.clientX;
    lastY = event.clientY;
    yaw += velocityYaw;
    pitch = Three.MathUtils.clamp(pitch + velocityPitch, .12, 1.25);
    idle = 0;
    dirty = true;
  });
  function release(event) {
    if (event.pointerId === pointer) pointer = null;
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  function tick() {
    if (!visible) return;
    requestAnimationFrame(tick);
    if (pointer === null && !motion.matches) {
      velocityYaw *= .94;
      velocityPitch *= .9;
      yaw += velocityYaw;
      pitch = Three.MathUtils.clamp(pitch + velocityPitch, .12, 1.25);
      idle++;
      if (idle > 90) yaw += .0026;
      if (Math.abs(velocityYaw) + Math.abs(velocityPitch) > .0001 || idle > 90) dirty = true;
    }
    if (!dirty || !display.visible) return;
    dirty = false;
    positionCamera(camera, yaw, pitch);
    renderer.render(scene, camera);
  }

  function positionCamera(camera, yaw, pitch) {
    const halfFov = Three.MathUtils.degToRad(camera.fov / 2);
    const halfHorizontal = Math.atan(Math.tan(halfFov) * camera.aspect);
    const distance = framing.radius / Math.sin(Math.min(halfFov, halfHorizontal)) * 1.06;
    camera.position.set(
      distance * Math.cos(pitch) * Math.sin(yaw),
      distance * Math.sin(pitch),
      distance * Math.cos(pitch) * Math.cos(yaw)
    ).add(framing.center);
    camera.lookAt(framing.center);
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      if (!visible && entry.isIntersecting) requestAnimationFrame(tick);
      visible = entry.isIntersecting;
    }).observe(stage);
  } else {
    visible = true;
    requestAnimationFrame(tick);
  }

  function update(key) {
    if (key === "sole") selectSole();
    if (key === "strap") updateStrap();
    dirty = true;
  }

  update.capture = async () => {
    if (!stage.classList.contains("ready") || renderer.getContext().isContextLost()) throw new Error("Preview unavailable");
    const width = 1024, height = 768;
    const output = document.createElement("canvas");
    output.width = width;
    output.height = height;
    const context = output.getContext("2d", { alpha: false });
    if (!context) throw new Error("Capture unavailable");
    const previousSize = renderer.getSize(new Three.Vector2());
    const previousRatio = renderer.getPixelRatio();
    const snapshot = camera.clone();
    snapshot.aspect = width / height;
    snapshot.updateProjectionMatrix();
    positionCamera(snapshot, .55, .32);
    try {
      renderer.setPixelRatio(1);
      renderer.setSize(width, height, false);
      renderer.render(scene, snapshot);
      context.fillStyle = "#f7f4ef";
      context.fillRect(0, 0, width, height);
      context.drawImage(renderer.domElement, 0, 0);
    } finally {
      renderer.setSize(previousSize.x, previousSize.y, false);
      renderer.setPixelRatio(previousRatio);
      dirty = true;
    }
    for (const quality of [.92, .8, .65]) {
      const blob = await new Promise(resolve => output.toBlob(resolve, "image/jpeg", quality));
      if (blob?.type === "image/jpeg" && blob.size > 0 && blob.size <= 512 * 1024) return blob;
    }
    throw new Error("Could not encode reference");
  };
  return update;
}

const stage = document.getElementById("atStage");
if (stage) initAtelier(stage);
