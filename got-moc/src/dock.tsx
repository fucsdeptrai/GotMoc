import { Bookmark, Box, House, Palette, Search, ShoppingBag, ShoppingCart } from "lucide-react";
import { useEffect, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { MagnificationDock, type DockItemData } from "./components/MagnificationDock";
import { Ribbons } from "./components/Ribbons";

const dialogIds = ["search", "saved", "cart-drawer"] as const;

function readDockState() {
  const page = document.querySelector<HTMLElement>("[data-page]:not([hidden])");
  const route = page?.dataset.page ?? "";
  return {
    route,
    catalog: route === "bo-suu-tap" || route === "daily" || page?.hasAttribute("data-product"),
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

function QuickNavigation({ mount }: { mount: HTMLElement }) {
  const onTurntable = mount.dataset.dockPage === "turntable";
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

    if (!onTurntable) {
      const url = new URL(location.href);
      const requested = dialogIds.find(id => id === url.searchParams.get("mo"));
      if (requested) {
        const button = mount.querySelector<HTMLButtonElement>('[data-open="' + requested + '"]');
        button?.focus({ preventScroll: true });
        button?.click();
        url.searchParams.delete("mo");
        try {
          history.replaceState(history.state, "", url);
        } catch { /* Một số trình duyệt giới hạn đổi URL của tệp mở tại máy. */ }
      }
    }

    return () => {
      document.body.classList.remove("has-quick-dock");
      observer.disconnect();
      window.removeEventListener("got-moc:navigation", update);
    };
  }, [mount, onTurntable]);

  const mainPath = onTurntable ? "index.html" : "";
  const openDialog = (dialog: typeof dialogIds[number]) => onTurntable
    ? { href: "index.html?mo=" + dialog + "#/" }
    : { dialog };
  const items: DockItemData[] = [
    { label: "Trang chủ", icon: <House />, href: mainPath + "#/", current: !onTurntable && !state.route,
      onClick: !onTurntable && !state.route ? scrollToTop : undefined },
    { label: "Cửa hàng", icon: <ShoppingBag />, href: mainPath + "#/bo-suu-tap", current: !onTurntable && state.catalog },
    { label: "Tự phối quai", icon: <Palette />, href: mainPath + "#/thiet-ke", current: !onTurntable && state.route === "thiet-ke" },
    { label: "Bục xoay 3D", icon: <Box />, href: "san-khau-3d-thu.html", current: onTurntable,
      onClick: onTurntable ? scrollToTop : undefined },
    { label: "Tìm kiếm", icon: <Search />, ...openDialog("search") },
    { label: "Đã lưu", icon: <Bookmark />, count: state.saved, ...openDialog("saved") },
    { label: "Giỏ đặt thử", icon: <ShoppingCart />, count: state.cart, ...openDialog("cart-drawer") }
  ];

  return <MagnificationDock items={items} panelHeight={60} baseItemSize={44} magnification={64} dockHeight={96} />;
}

const mount = document.getElementById("gm-dock");
if (mount) {
  const heroRibbons = document.getElementById("gm-hero-ribbons");
  createRoot(mount).render(
    <>
      <QuickNavigation mount={mount} />
      {heroRibbons && createPortal(
        <Ribbons interactionTarget={heroRibbons.parentElement ?? undefined} />,
        heroRibbons
      )}
    </>
  );
}
