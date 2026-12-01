import { Bookmark, House, Palette, Search, ShoppingBag, ShoppingCart } from "lucide-react";
import { useEffect, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { MagnificationDock, type DockItemData } from "./components/MagnificationDock";
import { Ribbons } from "./components/Ribbons";

function readDockState() {
  const page = document.querySelector<HTMLElement>("[data-page]:not([hidden])");
  const route = page?.dataset.page ?? "";
  return {
    route,
    catalog: route === "bo-suu-tap" || page?.hasAttribute("data-product"),
    saved: Number(document.getElementById("saved-count")?.textContent) || 0,
    cart: Number(document.getElementById("cart-count")?.textContent) || 0
  };
}

function scrollToTop(event: MouseEvent<HTMLAnchorElement | HTMLButtonElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
}

function QuickNavigation() {
  const [state, setState] = useState(readDockState);

  useEffect(() => {
    document.body.classList.add("has-quick-dock");
    const update = () => setState(readDockState());
    const observer = new MutationObserver(update);
    for (const counter of document.querySelectorAll("#saved-count, #cart-count")) {
      observer.observe(counter, { childList: true, characterData: true, subtree: true });
    }
    window.addEventListener("got-moc:navigation", update);
    update();

    return () => {
      document.body.classList.remove("has-quick-dock");
      observer.disconnect();
      window.removeEventListener("got-moc:navigation", update);
    };
  }, []);

  const items: DockItemData[] = [
    { label: "Trang chủ", icon: <House />, href: "#/", current: !state.route,
      onClick: !state.route ? scrollToTop : undefined },
    { label: "Cửa hàng", icon: <ShoppingBag />, href: "#/bo-suu-tap", current: state.catalog },
    { label: "Tự phối quai", icon: <Palette />, href: "#/thiet-ke", current: state.route === "thiet-ke" },
    { label: "Tìm kiếm", icon: <Search />, dialog: "search" },
    { label: "Đã lưu", icon: <Bookmark />, count: state.saved, dialog: "saved" },
    { label: "Giỏ hàng", icon: <ShoppingCart />, count: state.cart, dialog: "cart-drawer" }
  ];

  return <MagnificationDock items={items} panelHeight={60} baseItemSize={44} magnification={64} dockHeight={96} />;
}

const mount = document.getElementById("gm-dock");
if (mount) {
  const ribbonMounts = document.querySelectorAll<HTMLElement>("#gm-hero-ribbons, .silk-accent");
  createRoot(mount).render(
    <>
      <QuickNavigation />
      {Array.from(ribbonMounts, target => createPortal(
        <Ribbons interactionTarget={target.parentElement ?? undefined} />,
        target,
        target.id
      ))}
    </>
  );
}
