import type { Item } from "./media";
import type { Inventory } from "./serial";

export const styles = ["off", "painted", "graphic"] as const;
export function plan(sd: Inventory, catalog: Item[], style: string) {
  if (
    !sd.ready ||
    sd.token === undefined ||
    !sd.archive ||
    sd.warning ||
    sd.pack === undefined ||
    !["painted", "graphic"].includes(style)
  )
    return;
  const items: Item[] = [];
  let uploads = 0;
  for (const prefix of ["joy", "lum", "sor", "glo"]) {
    for (let n = sd.packIntro ? 0 : 1; n <= 5; n++) {
      const id = prefix + n + (style === "graphic" ? "-graphic" : "");
      if (sd.ids.picture.includes(id)) continue;
      const item = catalog.find((i) => i.kind === "picture" && i.id === id);
      if (!item) return;
      if (!sd.archive.picture.includes(id)) uploads++;
      items.push(item);
    }
  }
  return {
    items,
    fits:
      items.length + sd.ids.picture.length <= 640 &&
      (!uploads ||
        (sd.free !== undefined && sd.free >= uploads * (368 * 448 * 2 + 8))),
  };
}
