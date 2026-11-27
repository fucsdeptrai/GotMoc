"use strict";

(() => {
  const api = window.GotMocAPI;
  const byId = id => document.getElementById(id);
  const products = new Map(productPages.map(page => [page.dataset.page, page.querySelector("h1").textContent]));
  const order = byId("order-form");
  const picker = byId("pick-product");
  const contact = byId("contact-form");
  const contactHints = contact.querySelectorAll("[data-contact-context]");
  const cartKey = "gm_cart";
  let cart = [];
  let orderPending = false;

  try {
    const stored = JSON.parse(readLocal(cartKey) || "[]");
    if (Array.isArray(stored)) cart = stored.slice(0, 30).filter(item =>
      item && products.has(item.ma) && Number.isInteger(item.size) && item.size >= 34 && item.size <= 45 &&
      Number.isInteger(item.sl) && item.sl >= 1 && item.sl <= 20);
  } catch { /* Bỏ giỏ đã lưu nếu dữ liệu không đọc được. */ }

  for (const [slug, name] of products) picker.elements.ma.add(new Option(name, slug));
  for (let size = 34; size <= 45; size++) picker.elements.size.add(new Option(String(size), String(size)));
  picker.elements.size.value = "37";
  document.querySelectorAll("[data-order-product]").forEach(link => {
    link.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      picker.elements.ma.value = link.dataset.orderProduct;
    });
  });

  function renderCart() {
    const count = cart.reduce((sum, item) => sum + item.sl, 0);
    byId("cart-count").textContent = String(count);
    byId("cart-count").hidden = !count;
    const holder = byId("service-cart");
    holder.replaceChildren();
    picker.querySelector("button").disabled = orderPending;
    order.querySelector("button[type=submit]").disabled = !count || orderPending;
    if (!count) {
      holder.textContent = "Giỏ đang trống.";
      return;
    }
    for (const item of cart) {
      const row = document.createElement("div");
      row.className = "cart-item";
      const name = document.createElement("span");
      name.textContent = products.get(item.ma) + " · Size " + item.size + " · " + item.sl + " đôi";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "outline";
      remove.textContent = "Bỏ";
      remove.disabled = orderPending;
      remove.setAttribute("aria-label", "Bỏ " + name.textContent);
      remove.addEventListener("click", () => {
        cart = cart.filter(entry => entry !== item);
        updateCart();
        picker.querySelector("button").focus();
      });
      row.append(name, remove);
      holder.append(row);
    }
  }

  function updateCart() {
    writeLocal(cartKey, JSON.stringify(cart));
    renderCart();
  }

  picker.addEventListener("submit", event => {
    event.preventDefault();
    if (orderPending) return;
    const item = { ma: picker.elements.ma.value, size: Number(picker.elements.size.value), sl: Number(picker.elements.sl.value) };
    const existing = cart.find(entry => entry.ma === item.ma && entry.size === item.size);
    const status = byId("cart-status");
    if ((!existing && cart.length >= 30) || ((existing?.sl || 0) + item.sl > 20)) {
      status.textContent = "Giỏ tối đa 30 dòng và mỗi mẫu/size tối đa 20 đôi.";
      return;
    }
    if (existing) existing.sl += item.sl;
    else cart.push(item);
    status.textContent = "Đã thêm " + products.get(item.ma) + " vào giỏ.";
    updateCart();
  });

  function id() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,"0")).join("");
  }

  function connectForm(form, group) {
    const submit = form.querySelector("button[type=submit]");
    const feedback = form.querySelector("[data-feedback]");
    let signature, requestId, sending = false;
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (sending || (group === "don" && !cart.length)) return;
      const data = Object.fromEntries(new FormData(form));
      data.dongY = form.elements.dongY.checked;
      data.nhom = group;
      if (group === "don") data.items = cart.map(item => ({ ...item }));
      const current = JSON.stringify(data);
      if (current !== signature) {
        signature = current;
        requestId = id();
      }
      sending = true;
      submit.disabled = true;
      form.setAttribute("aria-busy", "true");
      if (group === "don") { orderPending = true; renderCart(); }
      feedback.textContent = "Đang gửi…";
      try {
        const result = await api.call({ ...data, requestId });
        if (!result.ok || !result.ma) throw new Error(result.loi || "Yêu cầu chưa được ghi nhận.");
        const email = result.email === "Chờ gửi" ? " Email xác nhận đã vào hàng chờ." :
          result.email === "Đã gửi" ? " Email xác nhận đã gửi." : "";
        feedback.textContent = "Đã ghi nhận. Mã " + result.ma + "." + email;
        form.reset();
        signature = undefined;
        if (group === "don") { cart = []; updateCart(); }
        else updateContactForm();
      } catch (error) {
        feedback.textContent = error.message || "Chưa gửi được. Bạn có thể thử lại.";
      } finally {
        sending = false;
        form.removeAttribute("aria-busy");
        if (group === "don") { orderPending = false; renderCart(); }
        else submit.disabled = false;
      }
    });
  }

  function updateContactForm() {
    const reason = contact.elements.loai.value;
    contact.elements.maDon.required = reason === "Tình trạng đơn hàng";
    for (const hint of contactHints) hint.hidden = hint.dataset.contactContext !== reason;
  }

  contact.elements.loai.addEventListener("change", updateContactForm);
  byId("send-draft").addEventListener("click", () => {
    contact.elements.loai.value = "Yêu cầu thiết kế riêng";
    contact.elements.noiDung.value = byId("draft-form").elements.idea.value;
    updateContactForm();
    location.hash = "#/lien-he/thiet-ke";
    requestAnimationFrame(() => {
      contact.scrollIntoView({ block: "start" });
      contact.elements.noiDung.focus({ preventScroll: true });
    });
  });
  connectForm(order, "don");
  connectForm(contact, "lien-he");
  renderCart();

  const { escape, markup, cover } = window.GotMocArticles;
  let articleRequest = 0;
  async function showArticles(path) {
    const seq = ++articleRequest;
    const region = byId("article-content");
    const slug = path.split("/")[1];
    region.textContent = "Đang tải bài viết…";
    try {
      const articles = (await api.articles()).filter(item => /^[a-z0-9-]{1,80}$/.test(item.duongDan));
      if (seq !== articleRequest) return;
      if (!slug) {
        region.innerHTML = articles.length ? '<ul class="article-list">' + articles.map(item =>
          '<li><a class="text-link" href="#/tap-chi/' + item.duongDan + '">' + escape(item.tieuDe) +
          "</a><p>" + escape(item.tomTat) + "</p></li>").join("") + "</ul>" : "<p>Chưa có bài viết đã xuất bản.</p>";
        return;
      }
      const item = articles.find(article => article.duongDan === slug);
      const photo = item && cover(item.anhBia);
      region.innerHTML = '<a class="text-link" href="#/tap-chi">Tất cả bài viết</a>' + (item
        ? '<article class="article-body"><h2>' + escape(item.tieuDe) + "</h2><p>" + escape(item.tomTat) + "</p>" +
          (photo ? '<img src="' + escape(photo) + '" alt="">' : "") + markup(item.noiDung) + "</article>"
        : "<p>Bài viết chưa xuất bản hoặc đã được gỡ.</p>");
      if (item) document.title = item.tieuDe + " | Gót Mộc";
    } catch (error) {
      if (seq === articleRequest) region.textContent = error.message || "Chưa tải được bài viết.";
    }
  }

  const analytics = byId("allow-analytics");
  const vercelScript = window.GOT_MOC_CONFIG.vercelAnalyticsScript;
  let vercelLoaded = false;
  analytics.disabled = !window.GOT_MOC_CONFIG.trackVisits || !api.valid;
  analytics.checked = !analytics.disabled && readLocal("gm_analytics") === "yes";
  analytics.addEventListener("change", () => {
    writeLocal("gm_analytics", analytics.checked ? "yes" : null);
    if (!analytics.checked) {
      writeLocal("gm_visitor", null);
      try { sessionStorage.removeItem("gm_visit"); } catch { /* Có thể bị chặn lưu trữ. */ }
    } else track(activeRoute);
  });

  function canTrack() {
    return !analytics.disabled && analytics.checked && !readLocal("gm_noibo") && /^https?:$/.test(location.protocol);
  }

  function track(path) {
    if (!canTrack()) return;
    if (!vercelLoaded && /^\/[a-z0-9/_-]+\/script\.js$/i.test(vercelScript)) {
      vercelLoaded = true;
      window.va ||= function () { (window.vaq ||= []).push(arguments); };
      window.va("beforeSend", event => {
        if (!canTrack()) return null;
        const url = new URL(event.url, location.href);
        url.search = "";
        return { ...event, url: url.href };
      });
      const script = document.createElement("script");
      script.src = vercelScript;
      document.head.append(script);
    }
    try {
      const visitor = readLocal("gm_visitor") || id();
      writeLocal("gm_visitor", visitor);
      const now = Date.now();
      let visit = JSON.parse(sessionStorage.getItem("gm_visit") || "null");
      if (!visit || now - visit.last > 30 * 60 * 1000) visit = { id: id() };
      visit.last = now;
      sessionStorage.setItem("gm_visit", JSON.stringify(visit));
      const url = new URL(location.href);
      const utm = ["utm_source", "utm_medium", "utm_campaign"].map(key =>
        (url.searchParams.get(key) || "").replace(/[^a-z0-9_.-]/gi, "").slice(0, 30));
      const referrer = document.referrer ? new URL(document.referrer).hostname : "";
      const source = utm[0] ? "utm: " + utm.filter(Boolean).join(" / ") :
        (referrer && referrer !== url.hostname ? referrer : "Trực tiếp");
      api.call({ hanh: "xem", khach: visitor, phien: visit.id, trang: "#/" + path, nguon: source,
        thietBi: matchMedia("(max-width: 760px)").matches ? "Điện thoại" : "Máy tính" }).catch(() => {});
    } catch { /* Lượt truy cập không ảnh hưởng đến điều hướng. */ }
  }

  function onRoute(path) {
    if (path.startsWith("lien-he/")) {
      contact.elements.loai.value = contactRoutes[path.split("/")[1]];
      updateContactForm();
    }
    if (path === "tap-chi" || path.startsWith("tap-chi/")) showArticles(path);
    else articleRequest++;
    track(path);
  }

  window.addEventListener("got-moc:navigation", event => onRoute(event.detail));
  onRoute(activeRoute);
})();
