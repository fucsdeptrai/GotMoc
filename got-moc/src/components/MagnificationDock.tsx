import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
  type SpringOptions
} from "framer-motion";
import { useEffect, useMemo, useRef, useState, type MouseEventHandler, type ReactNode } from "react";

export type DockItemData = {
  icon: ReactNode;
  label: string;
  href?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement | HTMLButtonElement>;
  dialog?: string;
  current?: boolean;
  count?: number;
  className?: string;
};

export type DockProps = {
  items: DockItemData[];
  className?: string;
  distance?: number;
  panelHeight?: number;
  baseItemSize?: number;
  dockHeight?: number;
  magnification?: number;
  spring?: SpringOptions;
};

function DockLabel({ label, hovered, reduced }: { label: string; hovered: MotionValue<number>; reduced: boolean }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => hovered.on("change", value => setVisible(value === 1)), [hovered]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.span
          className="gm-dock-label"
          role="tooltip"
          initial={{ opacity: 0, y: 0 }}
          animate={{ opacity: 1, y: reduced ? 0 : -6 }}
          exit={{ opacity: 0, y: 0 }}
          transition={{ duration: reduced ? 0 : .2 }}
        >
          {label}
        </motion.span>
      )}
    </AnimatePresence>
  );
}

type DockItemProps = {
  item: DockItemData;
  mouseX: MotionValue<number>;
  spring: SpringOptions;
  baseItemSize: number;
  magnification: number;
  distance: number;
  reduced: boolean;
};

function DockItem({ item, mouseX, spring, distance, baseItemSize, magnification, reduced }: DockItemProps) {
  const ref = useRef<HTMLDivElement>(null);
  const hovered = useMotionValue(0);
  const mouseDistance = useTransform(mouseX, x => {
    const bounds = ref.current?.getBoundingClientRect();
    return x - (bounds ? bounds.left + bounds.width / 2 : 0);
  });
  const targetSize = useTransform(mouseDistance, [-distance, 0, distance], [baseItemSize, magnification, baseItemSize]);
  const size = useSpring(targetSize, spring);
  const control = {
    className: "gm-dock-control",
    "aria-label": item.count ? item.label + " (" + item.count + ")" : item.label,
    "aria-current": item.current ? "page" as const : undefined,
    onClick: item.onClick,
    onFocus: () => hovered.set(1),
    onBlur: () => hovered.set(ref.current?.matches(":hover") ? 1 : 0),
  };
  const content = (
    <>
      <span className="gm-dock-icon" aria-hidden="true">{item.icon}</span>
      {Boolean(item.count) && <span className="gm-dock-count" aria-hidden="true">{item.count}</span>}
    </>
  );

  return (
    <motion.div
      ref={ref}
      className={["gm-dock-item", item.className].filter(Boolean).join(" ")}
      style={{ width: reduced ? baseItemSize : size, height: reduced ? baseItemSize : size }}
      onHoverStart={() => hovered.set(1)}
      onHoverEnd={() => hovered.set(ref.current?.matches(":focus-within") ? 1 : 0)}
    >
      {item.href ? (
        <a {...control} href={item.href}>{content}</a>
      ) : (
        <button
          {...control}
          type="button"
          data-open={item.dialog}
          aria-haspopup={item.dialog ? "dialog" : undefined}
          aria-controls={item.dialog}
        >
          {content}
        </button>
      )}
      <DockLabel label={item.label} hovered={hovered} reduced={reduced} />
    </motion.div>
  );
}

export function MagnificationDock({
  items,
  className = "",
  spring = { mass: .1, stiffness: 150, damping: 12 },
  magnification = 64,
  distance = 180,
  panelHeight = 60,
  dockHeight = 96,
  baseItemSize = 44
}: DockProps) {
  const mouseX = useMotionValue(Infinity);
  const hovered = useMotionValue(0);
  const reduced = useReducedMotion() === true;
  const maxHeight = useMemo(() => Math.max(dockHeight, magnification + magnification / 2 + 4), [dockHeight, magnification]);
  const targetHeight = useTransform(hovered, [0, 1], [panelHeight, maxHeight]);
  const height = useSpring(targetHeight, spring);

  function reset() {
    hovered.set(0);
    mouseX.set(Infinity);
  }

  return (
    <motion.div className="gm-dock-frame" style={{ height: reduced ? panelHeight : height }}>
      <motion.nav
        className={["gm-dock-bar", className].filter(Boolean).join(" ")}
        aria-label="Thanh điều hướng nhanh Gót Mộc"
        style={{ height: panelHeight }}
        onPointerMove={({ clientX, pointerType }) => {
          if (reduced || pointerType !== "mouse" || window.innerWidth < 500) {
            reset();
            return;
          }
          hovered.set(1);
          mouseX.set(clientX);
        }}
        onPointerLeave={reset}
      >
        {items.map(item => (
          <DockItem
            key={item.label}
            item={item}
            baseItemSize={baseItemSize}
            magnification={magnification}
            mouseX={mouseX}
            distance={distance}
            spring={spring}
            reduced={reduced}
          />
        ))}
      </motion.nav>
    </motion.div>
  );
}

export default MagnificationDock;
