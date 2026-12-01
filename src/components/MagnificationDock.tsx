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
import { useMemo, useRef, useState, type Dispatch, type FocusEvent, type MouseEventHandler, type ReactNode, type SetStateAction } from "react";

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

function DockLabel({ label, visible, reduced }: { label: string; visible: boolean; reduced: boolean }) {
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
  labelVisible: boolean;
  setActiveLabel: Dispatch<SetStateAction<string | null>>;
};

function DockItem({ item, mouseX, spring, distance, baseItemSize, magnification, reduced, labelVisible, setActiveLabel }: DockItemProps) {
  const ref = useRef<HTMLDivElement>(null);
  const mouseDistance = useTransform(mouseX, x => {
    const bounds = ref.current?.getBoundingClientRect();
    return x - (bounds ? bounds.left + bounds.width / 2 : 0);
  });
  const targetSize = useTransform(mouseDistance, [-distance, 0, distance], [baseItemSize, magnification, baseItemSize]);
  const size = useSpring(targetSize, spring);

  function showLabel() {
    setActiveLabel(item.label);
  }
  function hideLabel() {
    setActiveLabel(active => active === item.label ? null : active);
  }

  const control = {
    className: "gm-dock-control",
    "aria-label": item.count ? item.label + " (" + item.count + ")" : item.label,
    "aria-current": item.current ? "page" as const : undefined,
    onClick: item.onClick,
    onFocus: (event: FocusEvent<HTMLAnchorElement | HTMLButtonElement>) => {
      if (event.currentTarget.matches(":focus-visible")) showLabel();
    },
    onBlur: () => {
      if (!ref.current?.matches(":hover")) hideLabel();
    },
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
      onHoverStart={showLabel}
      onHoverEnd={() => {
        if (!ref.current?.querySelector(":focus-visible")) hideLabel();
      }}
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
      <DockLabel label={item.label} visible={labelVisible} reduced={reduced} />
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
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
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
        onKeyDown={event => {
          if (event.key === "Escape") setActiveLabel(null);
        }}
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
            labelVisible={activeLabel === item.label}
            setActiveLabel={setActiveLabel}
          />
        ))}
      </motion.nav>
    </motion.div>
  );
}

export default MagnificationDock;
