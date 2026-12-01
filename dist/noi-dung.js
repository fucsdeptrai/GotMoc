"use strict";

window.GotMocArticles = (() => {
  function escape(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);
  }

  function cover(value) {
    const url = String(value || "").trim();
    return /^https:\/\/[^\s]+$/i.test(url) || /^assets\/[a-z0-9/_-]+\.(?:png|jpe?g|webp)$/i.test(url) ? url : "";
  }

  function inline(text) {
    const tokens = /\[([^\]\n]+)\]\((https:\/\/[^\s)]+|#\/[a-z0-9/-]*)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g;
    let html = "";
    let start = 0;
    for (const match of text.matchAll(tokens)) {
      html += escape(text.slice(start, match.index));
      const [token, label, url, strong, emphasis] = match;
      if (url) {
        const outside = url[0] !== "#" ? ' target="_blank" rel="noopener noreferrer"' : "";
        html += '<a href="' + escape(url) + '"' + outside + ">" + escape(label) + "</a>";
      } else if (strong) html += "<strong>" + escape(strong) + "</strong>";
      else html += "<em>" + escape(emphasis) + "</em>";
      start = match.index + token.length;
    }
    return html + escape(text.slice(start));
  }

  function markup(value) {
    return String(value || "").replace(/\r/g, "").split(/\n{2,}/).map(part => {
      const block = part.trim();
      if (!block) return "";
      const image = block.match(/^!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)$/);
      if (image) return '<img src="' + escape(image[2]) + '" alt="' + escape(image[1]) + '" loading="lazy">';
      if (block.startsWith("### ")) return "<h4>" + inline(block.slice(4)) + "</h4>";
      if (block.startsWith("## ")) return "<h3>" + inline(block.slice(3)) + "</h3>";
      if (block.startsWith("> ")) return "<blockquote>" + inline(block.replace(/^> ?/gm, "")) + "</blockquote>";
      const marker = /^- /.test(block) ? /^- / : /^\d+\. /.test(block) ? /^\d+\. / : null;
      if (marker) {
        const element = /^- /.test(block) ? "ul" : "ol";
        return "<" + element + ">" + block.split("\n").map(line => "<li>" + inline(line.replace(marker, "")) + "</li>").join("") + "</" + element + ">";
      }
      return "<p>" + block.split("\n").map(inline).join("<br>") + "</p>";
    }).join("");
  }

  return { cover, markup, escape };
})();
