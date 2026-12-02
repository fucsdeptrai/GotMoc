"use strict";

(() => {
  const api = window.GotMocAPI;
  const byId = id => document.getElementById(id);
  const prices = { "re-play": 390000, "uy-linh-moc": 450000, "uyen-moc": 450000, wabi: 350000, sabi: 350000 };
  const products = new Map(productPages.map(page => [page.dataset.page, {
    name: page.querySelector("h1").textContent,
    image: page.querySelector(".photo-frame img").getAttribute("src"),
    price: prices[page.dataset.page]
  }]));
  const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
  for (const label of document.querySelectorAll("[data-catalog-price]")) {
    const product = products.get(label.dataset.catalogPrice);
    if (product) label.textContent = money.format(product.price);
  }
  const order = byId("order-form");
  const picker = byId("pick-product");
  const addButton = picker.querySelector("button");
  const submitOrder = order.querySelector("button[type=submit]");
  const cartCount = byId("cart-count");
  const cartList = byId("service-cart");
  const cartEmpty = byId("cart-empty");
  const cartTotal = byId("cart-total");
  const cartStatus = byId("cart-status");
  const itemTemplate = byId("cart-item-template");
  const checkout = byId("checkout");
  const confirmation = byId("order-confirmation");
  const contact = byId("contact-form");
  const contactHints = contact.querySelectorAll("[data-contact-context]");
  const cartKey = "gm_cart";
  let cart = [];

  try {
    const stored = JSON.parse(readLocal(cartKey) || "[]");
    if (Array.isArray(stored)) cart = stored.slice(0, 30).filter(item =>
      item && products.has(item.ma) && Number.isInteger(item.size) && item.size >= 34 && item.size <= 45 &&
      Number.isInteger(item.sl) && item.sl >= 1 && item.sl <= 20).map(({ ma, size, sl }) => ({ ma, size, sl }));
  } catch { /* Bỏ giỏ đã lưu nếu dữ liệu không đọc được. */ }

  for (const [slug, product] of products) picker.elements.ma.add(new Option(product.name, slug));
  for (let size = 34; size <= 45; size++) picker.elements.size.add(new Option(String(size), String(size)));
  addButton.disabled = false;

  function total() {
    return cart.reduce((sum, item) => sum + products.get(item.ma).price * item.sl, 0);
  }

  function renderTotals() {
    const count = cart.reduce((sum, item) => sum + item.sl, 0);
    cartCount.textContent = String(count);
    cartCount.hidden = !count;
    cartTotal.textContent = money.format(total());
    cartEmpty.hidden = Boolean(count);
    cartList.hidden = !count;
    submitOrder.disabled = !count;
  }

  function renderCart() {
    cartList.replaceChildren();
    for (const item of cart) {
      const product = products.get(item.ma);
      const itemLabel = product.name + " · Size " + item.size;
      const row = itemTemplate.content.firstElementChild.cloneNode(true);
      row.querySelector("img").src = product.image;
      row.querySelector(".cart-item-info strong").textContent = product.name;
      row.querySelector(".cart-item-info p").textContent = "Size " + item.size + " · " + money.format(product.price) + "/đôi";

      const amount = row.querySelector(".cart-item-actions strong");
      amount.textContent = money.format(product.price * item.sl);
      const quantity = row.querySelector("select");
      for (let pairs = 1; pairs <= 20; pairs++) quantity.add(new Option(String(pairs), String(pairs)));
      quantity.value = String(item.sl);
      quantity.setAttribute("aria-label", "Số đôi " + itemLabel);
      quantity.addEventListener("change", () => {
        item.sl = Number(quantity.value);
        amount.textContent = money.format(product.price * item.sl);
        saveCart();
      });

      const remove = row.querySelector("button");
      remove.setAttribute("aria-label", "Bỏ " + itemLabel);
      remove.addEventListener("click", () => {
        const nextFocus = (row.nextElementSibling || row.previousElementSibling)?.querySelector("button");
        cart = cart.filter(entry => entry !== item);
        row.remove();
        saveCart();
        cartStatus.textContent = "Đã bỏ " + itemLabel + " khỏi giỏ.";
        (nextFocus || addButton).focus();
      });
      cartList.append(row);
    }
  }

  function saveCart() {
    writeLocal(cartKey, cart.length ? JSON.stringify(cart) : null);
    renderTotals();
  }

  picker.addEventListener("submit", event => {
    event.preventDefault();
    const item = { ma: picker.elements.ma.value, size: Number(picker.elements.size.value), sl: Number(picker.elements.sl.value) };
    const existing = cart.find(entry => entry.ma === item.ma && entry.size === item.size);
    if ((!existing && cart.length >= 30) || ((existing?.sl || 0) + item.sl > 20)) {
      cartStatus.textContent = "Giỏ tối đa 30 dòng và mỗi mẫu/size tối đa 20 đôi.";
      return;
    }
    if (existing) existing.sl += item.sl;
    else cart.push(item);
    cartStatus.textContent = "Đã thêm " + products.get(item.ma).name + " · Size " + item.size + " vào giỏ.";
    renderCart();
    saveCart();
  });

  function openCheckout() {
    confirmation.hidden = true;
    checkout.hidden = false;
  }

  for (const field of [order.elements.ten, order.elements.diaChi]) {
    field.addEventListener("input", () => field.setCustomValidity(""));
  }

  order.addEventListener("submit", event => {
    event.preventDefault();
    if (!cart.length || checkout.hidden) return;
    for (const field of [order.elements.ten, order.elements.diaChi]) {
      field.setCustomValidity(field.value.trim() ? "" : "Vui lòng điền thông tin này.");
    }
    if (!order.reportValidity()) return;

    byId("order-code").textContent = "GM-DEMO-" + id().slice(0, 8).toUpperCase();
    byId("order-total").textContent = money.format(total());
    byId("order-items").replaceChildren(...cart.map(item => {
      const product = products.get(item.ma);
      const line = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = product.name + " · Size " + item.size + " × " + item.sl;
      const amount = document.createElement("strong");
      amount.textContent = money.format(product.price * item.sl);
      line.append(label, amount);
      return line;
    }));

    checkout.hidden = true;
    confirmation.hidden = false;
    order.reset();
    cartStatus.textContent = "";
    cart = [];
    renderCart();
    saveCart();
    byId("order-confirmation-title").focus();
  });
  byId("order-continue").addEventListener("click", event => {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) openCheckout();
  });

  function id() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,"0")).join("");
  }

  function connectContactForm(form) {
    const submit = form.querySelector("button[type=submit]");
    const feedback = form.querySelector("[data-feedback]");
    let signature, requestId, sending = false;
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (sending) return;
      const data = Object.fromEntries(new FormData(form));
      data.dongY = form.elements.dongY.checked;
      data.nhom = "lien-he";
      const current = JSON.stringify(data);
      if (current !== signature) {
        signature = current;
        requestId = id();
      }
      sending = true;
      submit.disabled = true;
      form.setAttribute("aria-busy", "true");
      feedback.textContent = "Đang gửi…";
      try {
        const result = await api.call({ ...data, requestId });
        if (!result.ok || !result.ma) throw new Error(result.loi || "Yêu cầu chưa được ghi nhận.");
        const email = result.email === "Chờ gửi" ? " Email xác nhận đã vào hàng chờ." :
          result.email === "Đã gửi" ? " Email xác nhận đã gửi." : "";
        feedback.textContent = "Đã ghi nhận. Mã " + result.ma + "." + email;
        form.reset();
        signature = undefined;
        updateContactForm();
      } catch (error) {
        feedback.textContent = error.message || "Chưa gửi được. Bạn có thể thử lại.";
      } finally {
        sending = false;
        form.removeAttribute("aria-busy");
        submit.disabled = false;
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
  connectContactForm(contact);
  renderCart();
  renderTotals();

  const { escape, markup, cover } = window.GotMocArticles;
  const articlePlaceholder = `
    <p class="page-intro">Gót Mộc đang tỉ mỉ chắt lọc những câu chuyện về nghệ thuật chế tác, hành trình giữ lửa nghề mộc và nguồn cảm hứng sống chậm để sớm gửi đến bạn. Trong lúc chờ đợi, mời bạn ghé thăm góc nhỏ của chúng mình trên mạng xã hội nhé.</p>
    <div class="actions">
      <a class="outline" href="https://www.tiktok.com/@gotmoc_vietnam">TikTok</a>
      <a class="outline" href="https://www.instagram.com/got_moc/">Instagram</a>
      <a class="outline" href="https://www.facebook.com/profile.php?id=61596090622567">Facebook</a>
      <a class="outline" href="https://www.youtube.com/@gotmoc_vietnam">YouTube</a>
    </div>`;
  let articleRequest = 0;
  async function showArticles(path) {
    const seq = ++articleRequest;
    const region = byId("article-content");
    const slug = path.split("/")[1];
    if (!slug && !api.valid) {
      region.innerHTML = articlePlaceholder;
      return;
    }
    region.textContent = "Đang tải bài viết…";
    try {
      const articles = (await api.articles()).filter(item => /^[a-z0-9-]{1,80}$/.test(item.duongDan));
      if (seq !== articleRequest) return;
      if (!slug) {
        region.innerHTML = articles.length ? '<ul class="article-list">' + articles.map(item =>
          '<li><a class="text-link" href="#/tap-chi/' + item.duongDan + '">' + escape(item.tieuDe) +
          "</a><p>" + escape(item.tomTat) + "</p></li>").join("") + "</ul>" : articlePlaceholder;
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
    if (path.startsWith("dat-thu/")) {
      picker.elements.ma.value = path.split("/")[1];
      picker.elements.size.value = "";
      picker.elements.sl.value = "1";
      cartStatus.textContent = "";
      openCheckout();
    }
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
