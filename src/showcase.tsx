import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { CLOG_MODELS, ClogStage3D, preloadClogStage, wrapClog } from "./components/ClogStage3D";

const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

function readProduct(slug: string) {
  const page = document.querySelector<HTMLElement>(`[data-product][data-page="${slug}"]`)!;
  const photo = page.querySelector<HTMLImageElement>(".photo-frame img")!;
  return {
    name: page.querySelector("h1")!.textContent!,
    description: page.querySelector(".product-summary")!.textContent!,
    href: "#/" + slug,
    orderHref: "#/dat-thu/" + slug,
    photo: photo.getAttribute("src")!,
    alt: photo.alt
  };
}

function Showcase({ container, info }: { container: HTMLElement; info: HTMLElement | null }) {
  const [products] = useState(() => CLOG_MODELS.map(({ slug }) => readProduct(slug)));
  const [step, setStep] = useState(0);
  const [auto, setAuto] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(motion.matches);
  const [visible, setVisible] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const active = wrapClog(step);
  const product = products[active];

  useEffect(() => {
    const update = () => {
      setReducedMotion(motion.matches);
      if (motion.matches) setAuto(false);
    };
    motion.addEventListener("change", update);
    return () => motion.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!("IntersectionObserver" in window)) {
      setMounted(true);
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      if (entry.isIntersecting) setMounted(true);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [container]);

  const onReady = useCallback(() => setReady(true), []);
  const onUnavailable = useCallback(() => setUnavailable(true), []);
  const onResetFocus = useCallback(() => setFocusRequest(0), []);
  const pick = useCallback((index: number) => {
    setFocusRequest(request => request + 1);
    const half = Math.floor(products.length / 2);
    setStep(current => current + wrapClog(index - current + half) - half);
  }, [products.length]);

  function move(direction: number) {
    setStep(current => current + direction);
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    move(event.key === "ArrowLeft" ? -1 : 1);
  }

  const productInfo = (
    <>
      <div className="spin-product-heading">
        <h3><a id="spin-product" href={product.href}>{product.name}</a></h3>
        <div className="spin-controls" id="spin-controls" role="group" aria-label="Chọn mẫu guốc" onKeyDown={handleKeys}>
          <button type="button" className="outline" id="spin-prev" aria-label="Mẫu trước" onClick={() => move(-1)}><ChevronLeft aria-hidden="true" /></button>
          <button type="button" className="outline" id="spin-next" aria-label="Mẫu sau" onClick={() => move(1)}><ChevronRight aria-hidden="true" /></button>
        </div>
      </div>
      <p className="spin-summary" id="spin-summary">
        {products.map(({ name, description }, index) => (
          <span key={name} className={index === active ? "is-active" : undefined}>{description}</span>
        ))}
      </p>
      <div className="actions spin-actions">
        <a className="button" href={product.orderHref} aria-label={`Chọn size & đặt hàng ${product.name}`}>
          Chọn size &amp; đặt hàng
        </a>
        <button
          type="button"
          className="spin-view"
          hidden={unavailable}
          disabled={!ready}
          aria-controls="spin-stage"
          onClick={() => focusRequest ? onResetFocus() : pick(active)}
        >
          {focusRequest ? "Về toàn cảnh" : "Xem cận cảnh"}
        </button>
        <button
          type="button"
          id="spin-auto"
          className="spin-auto"
          hidden={unavailable}
          disabled={!ready}
          onClick={() => setAuto(value => !value)}
        >
          {auto ? "Dừng tự xoay" : "Tự động xoay"}
        </button>
      </div>
      <p id="spin-status" className="visually-hidden" aria-live="polite">Đang chọn {product.name}</p>
    </>
  );

  return (
    <>
      <div className={`spin-stage${ready && !unavailable ? (focusRequest ? " is-ready is-focused" : " is-ready") : ""}`} id="spin-stage">
        {mounted && !unavailable && (
          <ClogStage3D
            step={step}
            auto={auto}
            focusRequest={focusRequest}
            visible={visible}
            reducedMotion={reducedMotion}
            onPick={pick}
            onResetFocus={onResetFocus}
            onReady={onReady}
            onUnavailable={onUnavailable}
          />
        )}
        {unavailable ? (
          <div className="spin-fallback">
            <img src={product.photo} alt={product.alt} />
            <p role="status">Không thể mở chế độ 3D. Bạn vẫn có thể xem từng mẫu.</p>
          </div>
        ) : !ready && <p className="spin-loading" role="status">Đang tải sân khấu 3D…</p>}
      </div>
      {info ? createPortal(productInfo, info) : productInfo}
    </>
  );
}

const container = document.getElementById("spin-showcase");
const info = document.getElementById("spin-info");
if (container) {
  preloadClogStage();
  createRoot(container).render(<Showcase container={container} info={info} />);
}
