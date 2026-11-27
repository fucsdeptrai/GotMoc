"use strict";

(() => {
  const stage = document.getElementById("spin-stage");
  const scene = document.getElementById("spin-scene");
  const ring = document.getElementById("spin-ring");
  const product = document.getElementById("spin-product");
  const summary = document.getElementById("spin-summary");
  const controls = document.getElementById("spin-controls");
  const autoButton = document.getElementById("spin-auto");
  const status = document.getElementById("spin-status");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const step = 360 / productPages.length;
  const basePitch = -9;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const cards = productPages.map((page, index) => {
    const card = document.createElement("a");
    const face = document.createElement("span");
    const caption = document.createElement("span");
    const photo = page.querySelector(".photo-frame img").cloneNode();
    card.href = "#/" + page.dataset.page;
    card.tabIndex = -1;
    card.className = "spin-card";
    card.style.setProperty("--card-angle", index * step + "deg");
    face.className = "spin-face";
    caption.className = "spin-caption";
    caption.textContent = page.querySelector("h1").textContent;
    photo.alt = "";
    photo.draggable = false;
    face.append(photo, caption);
    card.append(face);
    ring.append(card);
    return card;
  });
  const descriptions = productPages.map(page => {
    const text = document.createElement("span");
    text.textContent = page.querySelector(".product-summary").textContent;
    summary.append(text);
    return text;
  });

  let yaw = 0;
  let pitch = basePitch;
  let restingPitch = basePitch;
  let pointerPitch = 0;
  let targetYaw = null;
  let targetPitch = basePitch;
  let selected = -1;
  let speed = 0;
  let frame = 0;
  let previousTime = 0;
  let drag = null;
  let auto = !reduced.matches;
  let inView = !("IntersectionObserver" in window);
  let hovered = false;
  let controlsFocused = false;

  function layout() {
    const width = cards[0].offsetWidth;
    if (width) stage.style.setProperty("--ring-radius", width * 1.42 / (2 * Math.tan(Math.PI / cards.length)) + "px");
  }

  function updateSelection(angle) {
    const index = Math.round(-angle / step);
    const next = ((index % cards.length) + cards.length) % cards.length;
    if (next === selected) return;
    descriptions[selected]?.classList.remove("is-active");
    selected = next;
    product.href = cards[next].href;
    product.textContent = cards[next].textContent;
    descriptions[next].classList.add("is-active");
  }

  function paint() {
    scene.style.transform = "rotateX(" + pitch.toFixed(3) + "deg)";
    ring.style.transform = "rotateY(" + yaw.toFixed(3) + "deg)";
    cards.forEach((card, index) => {
      const facing = Math.cos((index * step + yaw) * Math.PI / 180);
      const opacity = clamp(.12 + (facing + .25) * 1.9, .1, 1);
      card.style.setProperty("--card-light", (.86 + .14 * facing).toFixed(3));
      card.style.setProperty("--card-opacity", opacity.toFixed(3));
      card.style.pointerEvents = facing > .02 ? "" : "none";
    });
    updateSelection(targetYaw ?? yaw);
  }

  function animate(time) {
    frame = 0;
    if (!inView) return;
    const elapsed = previousTime ? Math.min(time - previousTime, 40) : 1000 / 60;
    previousTime = time;
    if (!drag && targetYaw !== null) {
      yaw += (targetYaw - yaw) * (1 - Math.exp(-elapsed / 85));
      if (Math.abs(targetYaw - yaw) < .06) {
        yaw = targetYaw;
        targetYaw = null;
      }
    }
    const cruising = auto && !reduced.matches && !hovered && !controlsFocused && !drag;
    if (!drag && targetYaw === null) {
      speed += ((cruising ? .0084 : 0) - speed) * (1 - Math.exp(-elapsed / 240));
      if (!cruising && speed < .0002) speed = 0;
      yaw += speed * elapsed;
    }
    const aimPitch = clamp(targetPitch + pointerPitch, -42, 42);
    pitch += (aimPitch - pitch) * (1 - Math.exp(-elapsed / (drag ? 36 : 135)));
    if (Math.abs(aimPitch - pitch) < .05) pitch = aimPitch;
    paint();
    if (cruising || speed || targetYaw !== null || pitch !== aimPitch) queue();
    else previousTime = 0;
  }

  function queue() {
    if (inView && !frame) frame = requestAnimationFrame(animate);
  }

  function setAuto(value) {
    auto = value && !reduced.matches;
    autoButton.hidden = reduced.matches;
    autoButton.textContent = auto ? "Dừng tự xoay" : "Tự xoay";
  }

  function select(angle, elevation = restingPitch, announce = true) {
    setAuto(false);
    speed = 0;
    restingPitch = clamp(elevation, -42, 42);
    targetPitch = restingPitch;
    targetYaw = angle;
    pointerPitch = 0;
    if (reduced.matches) {
      yaw = angle;
      pitch = restingPitch;
      targetYaw = null;
      paint();
    } else {
      updateSelection(angle);
      queue();
    }
    if (announce) status.textContent = "Đang chọn " + product.textContent;
  }

  function stepFromCurrent(direction) {
    select((Math.round((targetYaw ?? yaw) / step) + direction) * step);
  }

  document.getElementById("spin-prev").addEventListener("click", () => stepFromCurrent(1));
  document.getElementById("spin-next").addEventListener("click", () => stepFromCurrent(-1));
  controls.addEventListener("keydown", event => {
    switch (event.key) {
      case "ArrowLeft": stepFromCurrent(1); break;
      case "ArrowRight": stepFromCurrent(-1); break;
      case "ArrowUp": select(targetYaw ?? yaw, restingPitch + 12, false); break;
      case "ArrowDown": select(targetYaw ?? yaw, restingPitch - 12, false); break;
      default: return;
    }
    event.preventDefault();
  });
  controls.addEventListener("focusin", () => {
    controlsFocused = true;
    if (targetYaw === null && auto) speed = 0;
  });
  controls.addEventListener("focusout", event => {
    if (controls.contains(event.relatedTarget)) return;
    controlsFocused = false;
    queue();
  });

  autoButton.addEventListener("click", () => {
    if (auto) {
      select(Math.round(yaw / step) * step, restingPitch, false);
    } else {
      setAuto(true);
      queue();
    }
  });

  stage.addEventListener("pointerdown", event => {
    if (drag || !event.isPrimary || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      card: event.target.closest(".spin-card"),
      movement: 0,
      time: event.timeStamp,
      yawSpeed: 0,
      pitchSpeed: 0
    };
    targetYaw = null;
    speed = 0;
    targetPitch = pitch;
    pointerPitch = 0;
    stage.setPointerCapture(event.pointerId);
    stage.classList.add("is-dragging");
  });

  stage.addEventListener("pointermove", event => {
    if (!drag && event.pointerType === "mouse" && !reduced.matches) {
      const box = stage.getBoundingClientRect();
      hovered = true;
      pointerPitch = -12 * ((event.clientY - box.top) / box.height - .5);
      queue();
      return;
    }
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const elapsed = Math.max(1, event.timeStamp - drag.time);
    drag.movement += Math.hypot(dx, dy);
    drag.yawSpeed = dx * .34 / elapsed;
    drag.pitchSpeed = -dy * .36 / elapsed;
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.time = event.timeStamp;
    yaw += dx * .34;
    targetPitch = clamp(targetPitch - dy * .36, -42, 42);
    if (reduced.matches) {
      pitch = targetPitch;
      paint();
    } else {
      queue();
    }
  });
  stage.addEventListener("pointerleave", () => {
    hovered = false;
    pointerPitch = 0;
    queue();
  });

  function release(event) {
    if (event.pointerId !== drag?.id) return;
    const distance = drag.movement + Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
    const tapped = event.type === "pointerup" && distance < 6 && drag.card;
    const coast = event.type === "pointerup" && !reduced.matches && event.timeStamp - drag.time < 75;
    const destination = yaw + (coast ? clamp(drag.yawSpeed * 100, -step, step) : 0);
    const elevation = targetPitch + (coast ? clamp(drag.pitchSpeed * 70, -15, 15) : 0);
    drag = null;
    stage.classList.remove("is-dragging");
    select(Math.round(destination / step) * step, elevation, !tapped);
    if (tapped) tapped.click();
  }

  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
  stage.addEventListener("lostpointercapture", release);
  reduced.addEventListener("change", () => {
    if (reduced.matches) select(Math.round(yaw / step) * step, restingPitch, false);
    else setAuto(false);
  });

  if ("ResizeObserver" in window) new ResizeObserver(layout).observe(stage);
  else window.addEventListener("resize", layout);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      previousTime = 0;
      if (inView) {
        layout();
        queue();
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
        hovered = false;
        pointerPitch = 0;
      }
    }).observe(stage);
  }
  setAuto(auto);
  layout();
  paint();
  queue();
})();
