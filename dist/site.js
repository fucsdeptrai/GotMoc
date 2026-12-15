"use strict";

const pages = Array.from(document.querySelectorAll("[data-page]"));
const productPages = pages.filter(page => page.hasAttribute("data-product"));
const pageByRoute = new Map(pages.map(page => [page.dataset.page, page]));
const main = document.getElementById("noi-dung");
const cartDrawer = document.getElementById("cart-drawer");
const nav = Array.from(document.querySelectorAll(".main-nav a"));
const catalogNav = document.querySelectorAll(".catalog-nav a");
const navMenus = Array.from(document.querySelectorAll(".nav-menu"));
const sectionRoutes = new Map(Array.from(document.querySelectorAll("[data-section-route]"),
  section => [section.dataset.sectionRoute, section]));
const routeAliases = new Map([
  ["daily", "bo-suu-tap/wabi-sabi"],
  ["workshop", "tram-trai-nghiem"]
]);
const contactRoutes = {
  "tra-cuu": "Tình trạng đơn hàng",
  "ho-tro": "Hỗ trợ đơn hàng",
  "tu-van": "Tư vấn 1:1",
  "qua-tang": "Quà tặng doanh nghiệp và cá nhân",
  "thiet-ke": "Yêu cầu thiết kế riêng",
  "quai": "Quai Module",
  "pop-up": "Workshop DIY",
  workshop: "Workshop DIY"
};
let activePage;
let activeRoute;
let atelierRequest;
let localShowcaseAssets;

// Pages cached before the startup script was added still load this file directly.
window.loadSiteScript ??= src => new Promise((resolve, reject) => {
  const script = document.createElement("script");
  script.src = src;
  script.onload = resolve;
  script.onerror = () => {
    script.remove();
    reject(new Error("Không thể tải " + src));
  };
  document.head.append(script);
});

function focusRouteTarget(target) {
  if (target.tagName === "DETAILS") target.open = true;
  target.scrollIntoView({ block: "start" });
  target.focus({ preventScroll: true });
}

function loadLocalShowcaseAssets() {
  if (location.protocol !== "file:" || window.gotMocShowcaseAssets) return Promise.resolve();
  localShowcaseAssets ??= loadSiteScript("assets/showcase/du-lieu-cuc-bo.js").catch(error => {
    localShowcaseAssets = undefined;
    throw error;
  });
  return localShowcaseAssets;
}

function loadAtelier() {
  atelierRequest ??= loadSiteScript("atelier.js?v=4").catch(() => {
    atelierRequest = undefined;
    if (activePage?.dataset.page === "thiet-ke") {
      document.getElementById("atStage").classList.add("nogl");
    }
  });
}

for (const eventName of ["pointerover", "focusin"]) {
  document.addEventListener(eventName, event => {
    if (event.target.closest('a[href="#/thiet-ke"]')) loadAtelier();
  });
}

function getRoutePath() {
  const requestedPath = location.hash.startsWith("#/") ? location.hash.slice(2) : "";
  return routeAliases.get(requestedPath) ?? requestedPath;
}

function route() {
  const path = getRoutePath();
  const article = /^tap-chi\/[a-z0-9-]{1,80}$/.test(path);
  const [area, detail, ...rest] = path.split("/");
  const sectionTarget = sectionRoutes.get(path);
  const contactRoute = area === "lien-he" && !rest.length && Object.hasOwn(contactRoutes, detail);
  const productOrder = area === "dat-thu" && !rest.length && pageByRoute.get(detail)?.hasAttribute("data-product");
  const subroute = article || sectionTarget || contactRoute || productOrder;
  const nextPage = pageByRoute.get(subroute ? area : path) || pageByRoute.get("");
  const nextRoute = subroute ? path : nextPage.dataset.page;

  if (nextRoute === activeRoute) return;
  if (cartDrawer.open) cartDrawer.close();
  const previousPage = activePage;
  activePage = nextPage;
  activeRoute = nextRoute;
  for (const page of pages) page.hidden = page !== activePage;

  const activePath = activePage.dataset.page;
  let navPath = activePath;
  if (activePage.hasAttribute("data-product")) navPath = "bo-suu-tap";
  else if (activePath !== "bo-suu-tap" && (sectionTarget || contactRoute)) navPath = nextRoute;
  for (const link of nav) {
    if (link.hash === "#/" + navPath) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  for (const link of catalogNav) {
    if (link.hash === "#/" + nextRoute) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
  for (const menu of navMenus) {
    const pointsToSupport = nextRoute === "ho-tro" && menu.querySelector('a[href^="#/ho-tro/"]');
    menu.classList.toggle("is-current", Boolean(pointsToSupport || menu.querySelector("[aria-current]")));
  }

  document.title = activePath
    ? activePage.querySelector("h1").textContent + " | Gót Mộc"
    : "Gót Mộc Việt Nam";

  if (activePath === "thiet-ke") loadAtelier();

  if (previousPage) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
  const target = sectionTarget || (contactRoute && document.getElementById("contact-form"));
  if (target) focusRouteTarget(target);
  window.dispatchEvent(new CustomEvent("got-moc:navigation", { detail: nextRoute }));
}

for (const link of catalogNav) {
  link.addEventListener("click", event => {
    if (link.hash !== "#/" + activeRoute || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = sectionRoutes.get(activeRoute);
    if (!target) return;
    event.preventDefault();
    focusRouteTarget(target);
  });
}

let pageTransition;
window.addEventListener("hashchange", () => {
  const path = getRoutePath();
  const withinCatalog = activePage?.dataset.page === "bo-suu-tap" &&
    (path === "bo-suu-tap" || (path.startsWith("bo-suu-tap/") && sectionRoutes.has(path)));
  if (withinCatalog || !document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      (!location.hash.startsWith("#/") && location.hash) || (location.hash === "#/" + activeRoute) ||
      (!location.hash && !activeRoute)) {
    pageTransition?.skipTransition();
    route();
    return;
  }
  document.documentElement.classList.add("gm-changing");
  pageTransition?.skipTransition();
  const transition = document.startViewTransition(route);
  pageTransition = transition;
  function finish() {
    if (pageTransition !== transition) return;
    pageTransition = undefined;
    document.documentElement.classList.remove("gm-changing");
  }
  transition.finished.then(finish, finish);
});
document.querySelector(".skip").addEventListener("click", event => {
  event.preventDefault();
  main.focus();
  main.scrollIntoView();
});
route();

const navHover = window.matchMedia("(hover: hover) and (pointer: fine)");
function closeNavMenus(except) {
  for (const menu of navMenus) if (menu !== except) menu.open = false;
}

for (const menu of navMenus) {
  const summary = menu.querySelector("summary");
  const panel = menu.querySelector(".nav-panel");
  let closeTimer;

  summary.addEventListener("click", () => closeNavMenus(menu));
  menu.addEventListener("pointerenter", event => {
    if (!navHover.matches || event.pointerType !== "mouse") return;
    clearTimeout(closeTimer);
    closeNavMenus(menu);
    menu.open = true;
  });
  menu.addEventListener("pointerleave", event => {
    if (!navHover.matches || event.pointerType !== "mouse") return;
    closeTimer = setTimeout(() => {
      if (!menu.matches(":hover") && !panel.contains(document.activeElement)) menu.open = false;
    }, 120);
  });
  menu.addEventListener("focusout", event => {
    // WebKit can blur the summary before dispatching a tap's click on a link.
    if (!event.relatedTarget || menu.contains(event.relatedTarget) ||
        (navHover.matches && menu.matches(":hover"))) return;
    menu.open = false;
  });
}
document.addEventListener("click", event => {
  const menu = event.target.closest(".nav-menu");
  if (!menu || event.target.closest("a")) closeNavMenus();
});
window.addEventListener("got-moc:navigation", () => closeNavMenus());
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  const opened = navMenus.find(menu => menu.open);
  if (!opened) return;
  opened.open = false;
  opened.querySelector("summary").focus();
});

function readLocal(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

const savedCount = document.getElementById("saved-count");
const savedItems = document.getElementById("saved-items");
const savedEmpty = document.getElementById("saved-empty");
const savedProducts = productPages.map(page => {
  const route = page.dataset.page;
  const key = "got-moc-" + route;
  return {
    route,
    key,
    name: page.querySelector("h1").textContent,
    button: page.querySelector("[data-save-product]"),
    saved: readLocal(key) === "1"
  };
});

function displaySaved() {
  for (const product of savedProducts) {
    product.button.textContent = (product.saved ? "Đã lưu " : "Lưu ") + product.name;
    product.button.setAttribute("aria-pressed", String(product.saved));
  }
  const items = savedProducts.filter(product => product.saved).map(product => {
    const row = document.createElement("div");
    row.className = "saved-item";
    const link = document.createElement("a");
    link.className = "text-link";
    link.href = "#/" + product.route;
    link.textContent = product.name;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "outline";
    remove.textContent = "Bỏ lưu";
    remove.setAttribute("aria-label", "Bỏ lưu " + product.name);
    remove.addEventListener("click", () => {
      setSaved(product, false);
      const nextButton = savedItems.querySelector("button") || document.querySelector("#saved form button");
      nextButton.focus();
    });
    row.append(link, remove);
    return row;
  });
  savedItems.replaceChildren(...items);
  savedCount.textContent = String(items.length);
  savedCount.hidden = !items.length;
  savedEmpty.hidden = Boolean(items.length);
}

function setSaved(product, value) {
  product.saved = value;
  writeLocal(product.key, value ? "1" : null);
  displaySaved();
}

for (const product of savedProducts) {
  product.button.addEventListener("click", () => setSaved(product, !product.saved));
}
displaySaved();

const draftKey = "got-moc-atelier-draft";
const draftForm = document.getElementById("draft-form");
const draftStatus = document.getElementById("draft-status");
draftForm.elements.idea.value = readLocal(draftKey) || "";
draftForm.addEventListener("submit", event => {
  event.preventDefault();
  const idea = draftForm.elements.idea.value.trim();
  if (!idea) {
    draftStatus.textContent = "Nhập ý tưởng trước khi lưu.";
    return;
  }
  draftStatus.textContent = writeLocal(draftKey, idea)
    ? "Đã lưu bản nháp trên trình duyệt này."
    : "Trình duyệt hiện không cho lưu bản nháp.";
});

const searchTerms = {
  "bo-suu-tap": "sản phẩm danh mục guốc giày dòng ứng dụng casual đi làm đi học dạo phố",
  "re-play": "replay re play y2k gothic",
  "uy-linh-moc": "nam phương tứ linh gấm",
  "uyen-moc": "nam phương tứ quý xà cừ",
  "wabi": "wabi-sabi hoa sen da lộn",
  "sabi": "wabi-sabi the rebel denim kintsugi",
  "thiet-ke": "tùy chỉnh thiết kế xưởng gỗ phối quai chất liệu",
  "phoi-do": "outfit y2k cách mặc thời trang",
  "cau-chuyen": "về chúng tôi FLEXUAL guốc mộc",
  "lien-he": "hỏi hỗ trợ facebook instagram tiktok",
  "dat-thu": "giỏ hàng đặt trước đặt guốc",
  "tap-chi": "bài viết blog tạp chí",
  "bao-mat": "chính sách quyền riêng tư dữ liệu",
  "quai-module": "strap module quai tháo rời",
  "tram-trai-nghiem": "pop-up pop up cửa hàng trải nghiệm tự vẽ guốc phối quai",
  "ho-tro": "faq đo size bảo quản",
  "bao-hanh": "đổi trả bảo hành",
  "dieu-khoan": "điều khoản dịch vụ"
};

// Tìm tiếng Việt không dấu, chuyển từ cách tìm trong Lộc Cộc.
function normalizeSearch(value) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

const query = document.getElementById("query");
const results = document.getElementById("results");
const indexedPages = pages.filter(page => page.dataset.page);

function displayResults() {
  const words = normalizeSearch(query.value.trim()).split(/\s+/);
  const items = indexedPages.flatMap(page => {
    const path = page.dataset.page;
    const name = page.querySelector("h1").textContent;
    const searchable = normalizeSearch(name + " " + searchTerms[path]);
    if (!words.every(word => searchable.includes(word))) return [];

    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = "#/" + path;
    link.textContent = name;
    item.append(link);
    return [item];
  });

  if (!items.length) {
    const empty = document.createElement("li");
    empty.textContent = "Không tìm thấy nội dung phù hợp.";
    items.push(empty);
  }
  results.replaceChildren(...items);
}

query.addEventListener("input", displayResults);

const cartContent = document.getElementById("cart-content");
const cartPage = cartContent.parentElement;
const dialogs = new Map(Array.from(document.querySelectorAll("dialog"), dialog => [dialog.id, dialog]));

document.addEventListener("click", event => {
  const trigger = event.target.closest("[data-open]");
  const dialog = dialogs.get(trigger?.dataset.open);
  if (!dialog || dialog.open) return;

  if (dialog.id === "search") {
    query.value = "";
    displayResults();
  }
  if (dialog === cartDrawer) cartDrawer.append(cartContent);
  dialog.showModal();
});

for (const dialog of dialogs.values()) {
  dialog.addEventListener("click", event => {
    if (event.target.closest('a[href^="#/"]')) dialog.close();
  });
}
cartDrawer.addEventListener("close", () => {
  if (!cartDrawer.open) cartPage.append(cartContent);
});
