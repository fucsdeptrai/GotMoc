"use strict";

(() => {
  const showcase = document.getElementById("spin-showcase");
  if (!showcase) return;

  function showLoadError() {
    const status = showcase.querySelector(".spin-loading");
    status.textContent = "Không thể tải sân khấu 3D.";
    const link = document.createElement("a");
    link.href = "#/bo-suu-tap";
    link.textContent = "Xem các mẫu guốc";
    status.append(link);
  }

  function loadShowcase() {
    loadLocalShowcaseAssets().then(() => {
      const script = document.createElement("script");
      script.src = "vong-xoay.js";
      script.addEventListener("error", showLoadError, { once: true });
      document.head.append(script);
    }, showLoadError);
  }

  if (!("IntersectionObserver" in window)) {
    loadShowcase();
    return;
  }
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    loadShowcase();
  }, { rootMargin: "280px 0px" });
  observer.observe(showcase);
})();

(() => {
  const home = document.querySelector(".home-page");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) return;

  if ("IntersectionObserver" in window) {
    const reveal = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.classList.add("is-visible");
        reveal.unobserve(target);
      }
    }, { threshold: .12, rootMargin: "0px 0px -4% 0px" });

    for (const heading of home.querySelectorAll("section[aria-labelledby] > h2, .feature-copy > h2, .atelier-intro-copy > h2")) {
      const title = heading.textContent.trim();
      const words = title.split(/\s+/).map((word, index) => {
        const mask = document.createElement("span");
        const text = document.createElement("span");
        mask.className = "motion-word";
        mask.setAttribute("aria-hidden", "true");
        mask.style.setProperty("--word-delay", 55 * index + "ms");
        text.textContent = word;
        mask.append(text);
        return mask;
      });
      heading.setAttribute("aria-label", title);
      heading.replaceChildren(...words.flatMap((word, index) => index ? [" ", word] : [word]));
      reveal.observe(heading);
    }

    const groups = [
      ".home-benefits article",
      ".feature-copy, .feature .photo-frame",
      ".faq details"
    ];
    for (const selector of groups) {
      home.querySelectorAll(selector).forEach((element, index) => {
        element.classList.add("motion-reveal");
        element.style.transitionDelay = 80 * index + "ms";
        element.addEventListener("transitionend", event => {
          if (event.target === element && event.propertyName === "opacity") element.style.transitionDelay = "";
        }, { once: true });
        reveal.observe(element);
      });
    }

    const tape = home.querySelector(".home-tape");
    const tapeObserver = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      tape.classList.add("is-moving");
      tapeObserver.disconnect();
    });
    tapeObserver.observe(tape);
  }

  const stack = home.querySelector(".home-stack");
  const cards = [...stack.children];
  const sticky = window.matchMedia("(min-width: 760px) and (min-height: 620px)");
  cards.forEach((card, index) => card.style.setProperty("--stack-top", 1.5 + index * 1.15 + "rem"));
  let stackFrame = 0;
  function updateStack() {
    stackFrame = 0;
    if (!sticky.matches || reduced.matches || home.hidden) return;
    const tops = cards.map(card => card.getBoundingClientRect().top);
    cards.slice(0, -1).forEach((card, index) => {
      const overlap = Math.max(0, Math.min(1, 1 - (tops[index + 1] - tops[index]) / card.offsetHeight));
      card.style.setProperty("--stack-scale", (1 - .06 * overlap).toFixed(3));
      card.style.setProperty("--stack-light", (1 - .12 * overlap).toFixed(3));
    });
  }
  function queueStack() {
    if (!stackFrame && !home.hidden && sticky.matches) stackFrame = requestAnimationFrame(updateStack);
  }
  window.addEventListener("scroll", queueStack, { passive: true });
  window.addEventListener("resize", queueStack);
  window.addEventListener("got-moc:navigation", queueStack);
  queueStack();

  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  const hero = home.querySelector(".hero");
  const prints = [...hero.querySelectorAll("[data-depth]")];
  let heroFrame = 0;
  hero.addEventListener("pointermove", event => {
    if (event.pointerType !== "mouse" || reduced.matches) return;
    cancelAnimationFrame(heroFrame);
    heroFrame = requestAnimationFrame(() => {
      const box = hero.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - .5;
      const y = (event.clientY - box.top) / box.height - .5;
      for (const print of prints) {
        print.style.setProperty("--motion-x", (-x * print.dataset.depth).toFixed(2) + "px");
        print.style.setProperty("--motion-y", (-y * print.dataset.depth).toFixed(2) + "px");
      }
    });
  });
  hero.addEventListener("pointerleave", () => {
    cancelAnimationFrame(heroFrame);
    for (const print of prints) {
      print.style.removeProperty("--motion-x");
      print.style.removeProperty("--motion-y");
    }
  });

  for (const card of home.querySelectorAll(".home-benefits article")) {
    card.classList.add("motion-tilt");
    card.addEventListener("pointermove", event => {
      if (event.pointerType !== "mouse" || reduced.matches) return;
      const box = card.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
      const y = Math.max(0, Math.min(1, (event.clientY - box.top) / box.height));
      card.style.setProperty("--tilt-x", (.5 - y) * 12 + "deg");
      card.style.setProperty("--tilt-y", (x - .5) * 12 + "deg");
      card.style.setProperty("--light-x", x * 100 + "%");
      card.style.setProperty("--light-y", y * 100 + "%");
    });
    card.addEventListener("pointerleave", () => {
      card.style.removeProperty("--tilt-x");
      card.style.removeProperty("--tilt-y");
    });
  }
})();
