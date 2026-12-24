import { expect, it } from "vitest";
import { plan } from "../src/mysteries";
import type { Inventory } from "../src/serial";
import type { Item } from "../src/media";
const items = ["joy", "lum", "sor", "glo"].flatMap((prefix) =>
  [1, 2, 3, 4, 5].map((n) => ({ kind: "picture", id: prefix + n }) as Item),
);
const card = {
  ready: true,
  token: 5,
  pack: 0,
  warning: "",
  free: 10000000,
  ids: { picture: ["joy1"] },
  archive: { picture: ["joy2"] },
} as unknown as Inventory;
it("keeps installed pictures and restores archived ones without allocating bytes", () => {
  const batch = plan(card, items, "painted")!;
  expect(batch.items).toHaveLength(19);
  expect(batch.items[0].id).toBe("joy2");
  expect(plan({ ...card, free: 18 * 329736 }, items, "painted")?.fits).toBe(
    true,
  );
  expect(plan({ ...card, free: 18 * 329736 - 1 }, items, "painted")?.fits).toBe(
    false,
  );
});
it("adds four openings only on capable cards and budgets for missing files", () => {
  const full = [...items, ...["joy0","lum0","sor0","glo0"].map(id => ({kind:"picture",id}) as Item)];
  const sd = {...card, packIntro:true, free:22 * 329736};
  expect(plan(sd, items, "painted")).toBeUndefined();
  expect(plan(card, full, "painted")?.items).toHaveLength(19);
  const batch = plan(sd, full, "painted")!;
  expect(batch.items).toHaveLength(23);
  expect(batch.items[0].id).toBe("joy0");
  expect(batch.fits).toBe(true);
  expect(plan({...sd,free:sd.free-1}, full, "painted")?.fits).toBe(false);
  expect(plan(sd, full.map(i=>({...i,id:i.id+"-graphic"})), "graphic")?.items).toHaveLength(24);
});
it("only offers a complete pack on supported writable SD cards", () => {
  for (const bad of [
    { pack: undefined },
    { token: undefined },
    { ready: false },
    { warning: "limited" as const },
  ])
    expect(plan({ ...card, ...bad }, items, "painted")).toBeUndefined();
  expect(plan(card, items.slice(0, -1), "painted")).toBeUndefined();
  expect(plan(card, items, "graphic")).toBeUndefined();
  expect(
    plan(
      card,
      items.map((i) => ({ ...i, id: i.id + "-graphic" })),
      "graphic",
    )?.items,
  ).toHaveLength(20);
});
