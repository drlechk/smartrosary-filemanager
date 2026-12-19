import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Item } from "../src/media";

// Avoid concurrent SD reads when a whole row enters the viewport.
let queue = Promise.resolve();
export function Preview({
  item,
  fallback,
}: {
  item: Item;
  fallback: ReactNode;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [src, set] = useState("");
  useEffect(() => {
    set("");
    if (item.file && /\.jpe?g$|\.png$/i.test(item.file.name)) {
      const url = URL.createObjectURL(item.file);
      set(url);
      return () => URL.revokeObjectURL(url);
    }
    const load = item.thumbnail;
    if (!load || !anchor.current) return;
    let visible = false;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) return;
      queue = queue
        .then(async () => {
          if (!visible) return;
          const url = await load();
          if (visible) {
            observer.disconnect();
            set(url);
          }
        })
        .catch(() => {});
    });
    observer.observe(anchor.current.parentElement!);
    return () => {
      visible = false;
      observer.disconnect();
    };
  }, [item.file, item.thumbnail]);
  return (
    <span ref={anchor} style={{ display: "contents" }}>
      {src ? <img src={src} alt="" onError={() => set("")} /> : fallback}
    </span>
  );
}
