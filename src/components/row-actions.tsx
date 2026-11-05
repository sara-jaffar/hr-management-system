"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal, type LucideIcon } from "lucide-react";

type Tone = "default" | "primary" | "danger";

/* ---------- icon button / link ---------- */

export function IconButton({
  label,
  onClick,
  disabled,
  tone = "default",
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`icon-btn${tone !== "default" ? ` is-${tone}` : ""}`}
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function IconLink({
  label,
  href,
  newTab,
  children,
}: {
  label: string;
  href: string;
  newTab?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      className="icon-btn"
      href={href}
      title={label}
      aria-label={label}
      {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}

/* ---------- one action, icon-only or labelled ---------- */

export function ActionButton({
  variant,
  label,
  text,
  icon: Icon,
  tone = "default",
  disabled,
  onClick,
}: {
  variant: "icon" | "full";
  label: string;
  text: string;
  icon: LucideIcon;
  tone?: Tone;
  disabled?: boolean;
  onClick: () => void;
}) {
  if (variant === "icon") {
    return (
      <IconButton label={label} tone={tone} disabled={disabled} onClick={onClick}>
        <Icon aria-hidden size={17} />
      </IconButton>
    );
  }
  const cls =
    tone === "primary"
      ? "primary-button btn-sm"
      : tone === "danger"
        ? "secondary-button btn-sm btn-danger-outline"
        : "secondary-button btn-sm";
  return (
    <button type="button" className={cls} aria-label={label} disabled={disabled} onClick={onClick}>
      {text}
    </button>
  );
}

/* ---------- "more" menu (fixed position, never clipped) ---------- */

export function ActionMenu({
  label,
  children,
}: {
  label: string;
  children: (close: () => void) => ReactNode;
}) {
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => setPos(null);

  useEffect(() => {
    if (!pos) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPos(null);
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as Element;
      if (button.current?.contains(target) || target.closest(".am-list")) return;
      setPos(null);
    };
    const onScroll = () => setPos(null);
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [pos]);

  function toggle() {
    if (pos) return close();
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    setPos({ top: rect.bottom + 6, right: window.innerWidth - rect.right });
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className="icon-btn"
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={pos !== null}
        onClick={toggle}
      >
        <MoreHorizontal aria-hidden size={18} />
      </button>
      {pos
        ? createPortal(
            <div className="am-list" role="menu" style={{ top: pos.top, right: pos.right }}>
              {children(close)}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export function MenuItem({
  icon: Icon,
  tone = "default",
  disabled,
  onClick,
  children,
}: {
  icon?: LucideIcon;
  tone?: "default" | "danger";
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className={`am-item${tone === "danger" ? " is-danger" : ""}`}
      disabled={disabled}
      onClick={onClick}
    >
      {Icon ? <Icon aria-hidden size={16} /> : null}
      {children}
    </button>
  );
}