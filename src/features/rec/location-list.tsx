"use client";
// 기준 위치 고르기 목록 (T5.16, REC-02). today-header의 칩을 누르면 바로 아래에 열린다.
// 홈 첫 로드 밖: 칩이 마운트 뒤 미리 받아 둔다(홈 JS 예산, T11.8). 열릴 때만 마운트되므로 포커스와 바깥 누르기도 여기서 맡는다.
import { Check, LocateFixed, MapPin } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import { focusRing } from "@/components/ui/interaction";
import { homeCopy } from "@/copy/home";
import { cn } from "@/lib/utils";
import type { BaseChoice } from "./base-location";
import type { LocationMenuProps } from "./today-header";

const copy = homeCopy.today;

export default function LocationList({
  id,
  base,
  offices,
  signedIn,
  onSaveOffice,
  chipRef,
  onSelect,
  onClose,
}: Omit<LocationMenuProps, "onChoose"> & {
  id: string;
  chipRef: RefObject<HTMLButtonElement | null>;
  onSelect: (choice: BaseChoice) => void;
  /** refocus: 칩으로 포커스를 돌려줄지 */
  onClose: (refocus: boolean) => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);

  // 열리면 고른 항목으로 포커스
  useEffect(() => {
    const el =
      listRef.current?.querySelector<HTMLElement>("[aria-current='true']") ??
      listRef.current?.querySelector<HTMLElement>("button, a");
    el?.focus();
  }, []);

  // 바깥을 누르면 닫는다
  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      const t = e.target as Node;
      if (listRef.current?.contains(t) || chipRef.current?.contains(t)) return;
      onClose(false);
    }
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [chipRef, onClose]);

  function onKeyDown(e: KeyboardEvent<HTMLUListElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose(true);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>("button, a") ?? [],
    );
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === "ArrowDown"
        ? items[(i + 1) % items.length]
        : items[(i - 1 + items.length) % items.length];
    next?.focus();
  }

  const isHere = base.kind === "here";
  const itemClass = cn(
    "flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-left type-label transition-colors duration-(--lm-duration-fast) ease-standard hover:bg-muted active:bg-muted",
    focusRing,
  );

  return (
    <ul
      ref={listRef}
      id={id}
      aria-label={copy.location.menuLabel}
      onKeyDown={onKeyDown}
      className="absolute top-full left-0 z-20 mt-2 flex w-64 max-w-[calc(100vw-3rem)] flex-col gap-0.5 rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-lg ease-enter motion-safe:animate-in motion-safe:fade-in-0 motion-safe:[animation-duration:var(--lm-duration-fast)] dark:border-input"
    >
      {offices.map((o) => {
        const current = base.kind === "office" && base.office.id === o.id;
        return (
          <li key={o.id}>
            <button
              type="button"
              aria-current={current || undefined}
              onClick={() => onSelect({ kind: "office", id: o.id })}
              className={itemClass}
            >
              <MapPin
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground"
                strokeWidth={1.5}
              />
              <span className="min-w-0 flex-1 truncate">{o.name}</span>
              {o.isDefault ? (
                <span className="type-caption text-muted-foreground">
                  {copy.location.defaultMark}
                </span>
              ) : null}
              {current ? (
                <Check
                  aria-hidden
                  className="size-4 shrink-0 text-foreground"
                  strokeWidth={1.75}
                />
              ) : null}
            </button>
          </li>
        );
      })}
      <li>
        <button
          type="button"
          aria-current={isHere || undefined}
          onClick={() => onSelect({ kind: "here" })}
          className={itemClass}
        >
          <LocateFixed
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground"
            strokeWidth={1.5}
          />
          <span className="min-w-0 flex-1 truncate">
            {copy.location.options.here}
          </span>
          {isHere ? (
            <Check
              aria-hidden
              className="size-4 shrink-0 text-foreground"
              strokeWidth={1.75}
            />
          ) : null}
        </button>
      </li>
      {offices.length === 0 && (signedIn || onSaveOffice) ? (
        <li className="mt-1 border-t border-border pt-1">
          {signedIn ? (
            <Link
              href="/me/offices/new"
              onClick={() => onClose(false)}
              className={cn(itemClass, "text-muted-foreground")}
            >
              {copy.location.addOffice}
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose(false);
                onSaveOffice?.();
              }}
              className={cn(itemClass, "text-muted-foreground")}
            >
              {copy.location.saveOffice}
            </button>
          )}
          {!signedIn ? (
            <p className="px-3 pt-1 pb-2 type-caption break-keep text-muted-foreground">
              {copy.location.guestNote}
            </p>
          ) : null}
        </li>
      ) : null}
    </ul>
  );
}
