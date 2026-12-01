"use strict";

window.GotMocAPI = (() => {
  const config = window.GOT_MOC_CONFIG;
  const app = "got-moc";
  const valid = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(config.endpoint);
  let check;

  async function read(url, options) {
    const response = await fetch(url, { credentials: "omit", cache: "no-store", ...options });
    if (!response.ok) throw new Error("Không kết nối được máy chủ Gót Mộc.");
    return response.json();
  }

  async function verify() {
    if (!valid) throw new Error("Gót Mộc chưa kết nối bảng tính. Vui lòng liên hệ nhóm qua mạng xã hội.");
    check ||= read(config.endpoint).then(result => {
      if (!result.ok || result.app !== app) throw new Error("URL đã cấu hình không phải máy chủ Gót Mộc.");
    }).catch(error => {
      check = null;
      throw error;
    });
    await check;
  }

  async function call(data) {
    await verify();
    return read(config.endpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ ...data, app })
    });
  }

  async function articles() {
    await verify();
    const result = await read(config.endpoint + "?hanh=bai");
    if (!result.ok || result.app !== app || !Array.isArray(result.bai)) {
      throw new Error(result.loi || "Chưa tải được bài viết.");
    }
    return result.bai;
  }

  return { valid, call, articles };
})();
