"use strict";

(() => {
  const byId = id => document.getElementById(id);
  const deck = byId("khung");
  const status = byId("tt");
  const picker = byId("di-slide");
  const from = byId("tu-ngay");
  const to = byId("den-ngay");
  const zoom = byId("xem");
  const api = window.GotMocAPI;
  const config = window.GOT_MOC_CONFIG;
  const platform = { fb: "Facebook", ig: "Instagram", tt: "TikTok" };
  const number = new Intl.NumberFormat("vi-VN");
  const vnDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short" });
  const today = vnDay.format(new Date());
  const recent = vnDay.format(new Date(Date.now() - 29 * 86400000));
  from.value = /^\d{4}-\d{2}-\d{2}$/.test(config.campaignStart) && config.campaignStart <= today ? config.campaignStart : recent;
  from.max = to.max = to.value = today;

  let token = "";
  try { token = sessionStorage.getItem("gm_admin_token") || ""; } catch { /* Khung mẫu vẫn xem được. */ }
  let index = Math.max(0, (parseInt(location.hash.slice(1), 10) || 1) - 1);
  let mode = "mau";
  let busy = false;
  let lastData = "";
  let titles = [];
  let liveRange = null;

  const escape = s => String(s ?? "").replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fmt = n => n == null || n === "" ? "—" : number.format(n);
  const percent = (n, total) => total ? fmt(Math.round(n / total * 1000) / 10) + "%" : "—";
  const shortDate = s => s ? s.slice(8, 10) + "/" + s.slice(5, 7) : "—";
  const photo = (filename, alt) =>
    '<figure class="report-shot"><img src="../assets/' + filename + '" alt="' + escape(alt) + '"></figure>';
  const card = (title, inner, accent = false) =>
    '<div class="o' + (accent ? ' toi' : '') + '"><h2>' + escape(title) + '</h2>' + inner + '</div>';
  const stat = (label, value) =>
    '<div class="report-stat"><span>' + escape(label) + '</span><b>' + escape(value) + '</b></div>';
  const metric = (label, value, note) => card(label,
    '<div class="so">' + fmt(value) + '</div><p class="report-note">' + escape(note) + '</p>');
  const list = entries => '<ul class="report-list">' + entries.map(entry => "<li>" + escape(entry) + "</li>").join("") + "</ul>";

  function table(headers, rows, empty = "Chưa có dữ liệu trong khoảng này.") {
    if (!rows.length) return '<p class="report-note">' + escape(empty) + '</p>';
    const line = (row, tag) => "<tr>" + row.map(value => "<" + tag + ">" + escape(value) + "</" + tag + ">").join("") + "</tr>";
    return '<table class="bang"><thead>' + line(headers, "th") + "</thead><tbody>" +
      rows.map(row => line(row, "td")).join("") + "</tbody></table>";
  }

  const counts = (values, limit = 8) => Object.entries(values || {}).sort((a, b) => b[1] - a[1])
    .slice(0, limit).map(([key, value]) => [key, fmt(value)]);
  const description = (text, style = "") => '<p class="' + style + '">' + escape(text) + '</p>';

  function trend(rows, key, label) {
    if (!rows.length) return description("Biểu đồ sẽ xuất hiện khi có số liệu theo ngày.", "report-note");
    const max = Math.max(1, ...rows.map(row => row[key] || 0));
    return '<div class="report-bars" role="img" aria-label="' + escape(label + " · từ " + rows[0].ngay + " đến " + rows.at(-1).ngay) + '">' +
      rows.map(row => '<i style="height:' + ((row[key] || 0) / max * 100).toFixed(2) + '%" title="' +
        escape(shortDate(row.ngay) + " · " + fmt(row[key] || 0)) + '"></i>').join("") +
      '</div><div class="report-bar-labels"><span>' + shortDate(rows[0].ngay) + '</span><span>' +
      shortDate(rows.at(-1).ngay) + '</span></div>';
  }

  function reportSlides(data, snapshot) {
    const sample = !data;
    const d = data || {};
    const traffic = d.traffic || {};
    const daily = Array.isArray(d.hangNgay) ? d.hangNgay : [];
    const range = sample ? "Khung trình bày · Số liệu để trống" : d.tu + " đến " + d.den;
    const dateLabel = snapshot ? "Chốt " + new Date(snapshot.luc).toLocaleString("vi-VN") : sample ? "Khung báo cáo" : "Số liệu trực tiếp";
    const empty = sample ? "Chỉ hiện số liệu sau khi kết nối và đăng nhập quản trị." : "Chưa có dữ liệu trong khoảng này.";
    const slides = [];
    function slide(section, title, content, grid = "c2", style = "", lead = "", art = "") {
      const num = String(slides.length + 1).padStart(2, "0");
      slides.push({ section, html:
        '<section class="sl ' + style + '" aria-label="' + escape(section) + '">' +
        '<p class="phan"><i>' + num + '</i>' + escape(section) + '</p><h1>' + escape(title) + '</h1>' +
        (lead ? description(lead, "mo-ta") : "") + art + '<div class="noi ' + grid + '">' + content + '</div>' +
        '<span class="chan">Gót Mộc · FLEXUAL</span><span class="so-trang">' + num + '</span></section>' });
    }

    slide("Mở đầu", "Thoát khuôn Mộc, bật gu Độc.",
      metric("Lượt xem website", traffic.xem, "Bộ đếm truy cập") +
      metric("Đơn đặt thử", d.don, "Google Sheet · Đơn hàng") +
      metric("Yêu cầu liên hệ", d.lienHe, "Google Sheet · Liên hệ"),
      "c3 report-kpis", "bia", "FLEXUAL · Chiến lược Quảng cáo · Đại học Văn Lang  |  " + range + "  |  " + dateLabel,
      '<figure class="report-cover"><img src="../assets/bia.webp" alt="Ảnh bìa thương hiệu Gót Mộc"></figure>');

    slide("Bối cảnh và mục tiêu", "Đưa guốc mộc vào tủ đồ của Gen Z",
      card("Ý tưởng", description("Giữ chất gỗ và phom guốc Việt, làm mới bằng chất liệu, đường nét và cách phối đồ.", "report-lead") +
        description("Gót Mộc dùng bộ sưu tập như một cách diễn giải cá tính của người mang.")) +
      card("Cách đo", list(["Mạng xã hội · lượt xem, tương tác và theo dõi mới.",
        "Website · lượt xem, khách, phiên và nguồn truy cập.",
        "Hành động · số đơn đặt thử, số đôi và yêu cầu liên hệ."]), true), "c2", "sang");

    slide("Nhận diện và sản phẩm", "Ba concept, năm mẫu guốc",
      card("Mộc Re:Play", photo("san-pham/re-play.webp","Guốc Re:Play") +
        description("Re:Play · đế xuồng gỗ, chi tiết Y2K và Gothic.")) +
      card("Wabi-Sabi", photo("san-pham/wabi.webp","Guốc Wabi") +
        description("Wabi và Sabi · vân gỗ, sự bất đối xứng và dấu vết thời gian.")) +
      card("Dấu Ấn Nam Phương", photo("san-pham/uy-linh-moc.webp","Guốc Uy Linh Mộc") +
        description("Uy Linh Mộc và Uyển Mộc · họa tiết Tứ Linh, Tứ Quý.")), "c3");

    slide("Triển khai website", "Từ khám phá mẫu đến gửi yêu cầu",
      card("Hành trình khách truy cập", list(["Xem bộ sưu tập và chi tiết từng mẫu.",
        "Chọn mẫu, size và số đôi trong giỏ đặt thử.",
        "Gửi biểu mẫu, nhận mã xác nhận để liên hệ lại."])) +
      card("Vận hành phía nhóm", list(["Google Sheets ghi đơn, chi tiết từng mẫu và yêu cầu liên hệ.",
        "Quản trị phân quyền cập nhật trạng thái, ghi chú và tạp chí.",
        "Số liệu được tổng hợp theo khoảng ngày và chốt khi cần nộp báo cáo."]), true),
      "c2", "sang", "Website thử nghiệm cho đồ án. Nhóm không thu tiền hoặc giao hàng.");

    slide("Website · Kết quả", "Lượt xem, phiên và nguồn truy cập",
      card("Bộ đếm website", stat("Lượt xem",fmt(traffic.xem)) + stat("Khách",fmt(traffic.khach)) +
        stat("Phiên",fmt(traffic.phien)) + stat("Tỷ lệ phiên chỉ xem một trang",percent(traffic.thoat,traffic.phien)) +
        description("Chỉ ghi nhận khách đã bật thống kê trên thiết bị.", "report-note")) +
      card("Nguồn truy cập nổi bật", table(["Nguồn","Phiên"],counts(d.nguonTruyCap),empty) +
        (d.vercel ? stat("Lượt xem trên Vercel",fmt(d.vercel.xem)) : ""), true));

    const requestsByDay = daily.map(row => ({ ...row, requests: (row.don || 0) + (row.lienHe || 0) }));
    slide("Website · Xu hướng", "Lượt xem và yêu cầu theo ngày",
      card("Lượt xem trang", trend(daily,"xem","Lượt xem trang")) +
      card("Đơn đặt thử và liên hệ", trend(requestsByDay,"requests","Đơn đặt thử và liên hệ"),true),
      "c2","sang","Biểu đồ tối đa 60 ngày gần nhất trong khoảng đang xem.");

    slide("Chuyển đổi thử nghiệm", "Khách chọn mẫu nào và gửi gì?",
      card("Số đôi theo mẫu", table(["Mẫu","Số đôi"],counts(d.mau,5),empty)) +
      card("Xử lý yêu cầu", stat("Đơn đặt thử",fmt(d.don)) + stat("Số đôi",fmt(d.soDoi)) +
        stat("Yêu cầu liên hệ",fmt(d.lienHe)) +
        table(["Trạng thái đơn","Số đơn"],counts(d.trangThai,4),empty), true));

    slide("Đa kênh", "Facebook, Instagram và TikTok",
      ["fb","ig","tt"].map(key => {
        const channel = (d.kenh || []).find(item => item.id === key);
        const has = channel && channel.soNgay > 0;
        return card(platform[key], stat("Ngày có số liệu",fmt(channel?.soNgay)) + stat("Lượt xem",fmt(has ? channel.xem : null)) +
          stat("Tương tác",fmt(has ? channel.tuongTac : null)) + stat("Theo dõi mới",fmt(has ? channel.theoDoi : null)) +
          stat("Tương tác / lượt xem",has ? percent(channel.tuongTac,channel.xem) : "—"));
      }).join(""), "c3", "sang", "Số liệu nhập vào Sheet hoặc đồng bộ từ tài khoản kênh đã kết nối.");

    const ads = Array.isArray(d.quangCao) ? d.quangCao : [];
    const totalSpend = ads.some(item => item.chi != null) ? ads.reduce((sum,item) => sum + (Number(item.chi) || 0),0) : null;
    slide("Quảng cáo", "Chi phí, click và phiên theo UTM",
      card("Chi tiết chiến dịch", table(["Kênh","Nội dung","Đã chi (đ)","Click","Phiên UTM"],ads.slice(0,8).map(item => [
        item.kenh || "Instagram",String(item.ten || "").slice(0,100),fmt(item.chi),fmt(item.clk),fmt(item.utmPhien)
      ]),empty)) +
      card("Phạm vi số liệu", stat("Đợt quảng cáo",fmt(sample ? null : ads.length)) + stat("Tổng đã chi (đ)",fmt(totalSpend)) +
        description("Gồm các đợt bắt đầu và kết thúc trong khoảng đã chọn. Phiên UTM là lượt vào web đo được với đúng mã chiến dịch.", "report-note"),true),
      "c52");

    slide("Minh chứng", "Các kênh và website Gót Mộc",
      card("Website", photo("san-pham/sabi.webp","Guốc Sabi trong bộ ảnh Gót Mộc") +
        '<p><a href="../index.html#/bo-suu-tap">Mở danh mục sản phẩm</a></p>') +
      card("Kênh công khai",
        '<ul class="report-list"><li><a href="https://www.facebook.com/profile.php?id=61596090622567" target="_blank" rel="noopener">Facebook Gót Mộc</a></li>' +
        '<li><a href="https://www.instagram.com/got_moc/" target="_blank" rel="noopener">Instagram @got_moc</a></li>' +
        '<li><a href="https://www.tiktok.com/@gotmoc_vietnam" target="_blank" rel="noopener">TikTok @gotmoc_vietnam</a></li></ul>' +
        description("Nhóm có thể mở trực tiếp từng kênh để đối chiếu nội dung và mốc chiến dịch.", "report-note"), true),
      "c2","sang");

    const mainSource = counts(d.nguonTruyCap,1)[0];
    const topProduct = counts(d.mau,1)[0];
    slide("Nhận định và bước tiếp theo", "Đối chiếu số liệu trước khi kết luận",
      card("Từ dữ liệu đang xem", stat("Nguồn có nhiều phiên nhất",mainSource?.[0] || "—") +
        stat("Mẫu được chọn nhiều nhất",topProduct?.[0] || "—") +
        table(["Loại yêu cầu","Số lượt"],counts(d.nguonLienHe,5),empty)) +
      card("Việc cần chốt với nhóm", list(["Đối chiếu với KPI đã thống nhất.",
        "Chọn bài và mốc hoạt động tiêu biểu có minh chứng.",
        "Ghi bài học và đề xuất dựa trên kết quả đã chốt."]),true));

    slide("Kết thúc", "Gót Mộc Việt Nam",
      card("FLEXUAL", description("Chiến lược Quảng cáo · Trường Đại học Văn Lang", "report-lead") +
        '<p><a href="../index.html">Mở website Gót Mộc</a></p>') +
      card("Cảm ơn", description("Cảm ơn thầy cô và các bạn đã theo dõi.", "report-lead"), true),
      "c2", "bia");
    return slides;
  }

  function fit() {
    const fullscreen = Boolean(document.fullscreenElement);
    const margin = fullscreen ? 0 : 18;
    const reserved = fullscreen ? 0 : 142;
    const scale = Math.min((innerWidth - margin) / 1280, (innerHeight - reserved) / 720);
    document.documentElement.style.setProperty("--k", Math.max(.08,scale));
  }

  function show(page, animate = true) {
    const slides = deck.querySelectorAll(".sl");
    const previous = index;
    index = Math.min(Math.max(0,page),slides.length-1);
    deck.style.setProperty("--huong",index < previous ? -1 : 1);
    slides.forEach((slide,i) => {
      slide.classList.toggle("on",i === index);
      slide.classList.toggle("vao",animate && i === index);
      slide.setAttribute("aria-hidden",String(i !== index));
    });
    picker.value = String(index);
    byId("lui").disabled = index === 0;
    byId("tiep").disabled = index === slides.length-1;
    byId("dem").textContent = (index+1) + " / " + slides.length;
    deck.querySelector(".tien-do").style.setProperty("--w",(index+1) / slides.length * 100 + "%");
    try { history.replaceState(null,"","#" + (index+1)); } catch { /* Đọc trực tiếp file vẫn chuyển được trang. */ }
  }

  function render(data, snapshot, nextMode, force = false) {
    const key = JSON.stringify({ ...data, luc: undefined, snapshot: snapshot?.luc, mode: nextMode });
    if (key === lastData && !force) return;
    const sameMode = nextMode === mode && lastData;
    const sections = reportSlides(data,snapshot);
    titles = sections.map(section => section.section);
    deck.innerHTML = sections.map(section => section.html).join("") + '<div class="tien-do" aria-hidden="true"><i></i></div>';
    picker.replaceChildren(...titles.map((title,i) => new Option(String(i+1).padStart(2,"0") + " · " + title,String(i))));
    lastData = key;
    mode = nextMode;
    for (const type of ["mau","chot","song"]) byId("n-" + type).setAttribute("aria-pressed",String(mode === type));
    show(index,!sameMode);
    fit();
  }

  async function call(hanh,payload = {}) {
    const result = await api.call({ ...payload, hanh, token });
    if (!result.ok) throw new Error(result.loi || "Không tải được báo cáo.");
    return result;
  }

  function dates() {
    if (!from.value || !to.value || from.value > to.value || to.value > today) {
      throw new Error("Chọn khoảng ngày hợp lệ đến hôm nay.");
    }
    return { tu: from.value, den: to.value };
  }

  async function load(nextMode, silent = false) {
    if (busy) return;
    busy = true;
    if (!silent) status.textContent = "Đang tải số liệu…";
    try {
      if (nextMode === "chot") {
        const result = await call("layChot");
        if (!result.chot) {
          status.textContent = "Chưa có bản chốt. Chọn Số trực tiếp để xem dữ liệu hiện tại.";
          return;
        }
        render(result.chot.du,result.chot,"chot");
      } else {
        const selectedRange = silent && liveRange ? liveRange : dates();
        const result = await call("baoCao",selectedRange);
        liveRange = selectedRange;
        render(result.baoCao,null,"song");
      }
      status.textContent = "";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
    }
  }

  byId("lui").onclick = () => show(index-1);
  byId("tiep").onclick = () => show(index+1);
  picker.onchange = () => show(Number(picker.value));
  byId("n-chieu").onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {
      status.textContent = "Trình duyệt chưa bật chế độ toàn màn hình.";
    });
  };
  byId("n-in").onclick = () => window.print();
  window.addEventListener("resize",fit);
  document.addEventListener("fullscreenchange",() => {
    document.body.classList.toggle("chieu",Boolean(document.fullscreenElement));
    fit();
  });
  window.addEventListener("keydown",event => {
    if (zoom.open || event.target.closest?.("input,select,textarea,button,a")) return;
    const targets = { ArrowLeft: index-1, PageUp: index-1, ArrowRight: index+1, PageDown: index+1, " ": index+1, Home: 0, End: titles.length-1 };
    if (!Object.hasOwn(targets,event.key)) return;
    event.preventDefault();
    show(targets[event.key]);
  });
  deck.addEventListener("click",event => {
    const img = event.target.closest(".report-shot img");
    if (img) {
      const target = zoom.querySelector("img");
      target.src = img.src;
      target.alt = img.alt;
      zoom.showModal();
      return;
    }
    if (!event.target.closest("a,button,select")) {
      const bounds = deck.getBoundingClientRect();
      show(index + (event.clientX < bounds.left + bounds.width/2 ? -1 : 1));
    }
  });
  zoom.addEventListener("click",() => zoom.close());
  byId("n-mau").onclick = () => { if (!busy) { render(null,null,"mau"); status.textContent = ""; } };
  byId("n-chot").onclick = () => load("chot");
  byId("n-song").onclick = byId("cap-nhat").onclick = () => load("song");
  byId("n-luu").onclick = async () => {
    if (busy || !window.confirm("Lưu bản chốt cho khoảng ngày đang chọn?")) return;
    busy = true;
    try {
      await call("chotSoLieu",dates());
    } catch (error) {
      status.textContent = error.message;
      return;
    } finally {
      busy = false;
    }
    await load("chot");
  };

  render(null,null,"mau",true);
  if (!api.valid || !token) return;
  call("toi").then(account => {
    if (!account.quyen.includes("xem")) {
      status.textContent = "Tài khoản chưa được cấp quyền xem số liệu.";
      return;
    }
    for (const id of ["n-chot","n-song","cap-nhat","tu-ngay","den-ngay"]) byId(id).hidden = false;
    byId("admin-link").textContent = "Quản trị";
    byId("n-luu").hidden = account.vaiTro !== "chinh";
    load("song");
    setInterval(() => { if (mode === "song" && !document.hidden) load("song",true); },30000);
  }).catch(error => { status.textContent = error.message; });
})();
