import { Problem } from "./messages";

export type Archive = Record<"voice" | "picture" | "tone", string[]>;

// A card holds one copy per media ID. Never derive paths from device strings.
export async function readArchive(
  send: (cmd: string) => Promise<Record<string, unknown>>,
  width: number,
  visible?: Archive,
) {
  const result: Archive = { picture: [], voice: [], tone: [] };
  const names = new Set<string>();
  let offset = 0;
  do {
    const { files, next } = await send("archive-list " + offset);
    if (
      !Array.isArray(files) ||
      files.length > 48 ||
      typeof next !== "number" ||
      (next !== 0 && (next !== offset + 48 || next > 65536))
    )
      throw new Problem("format");
    for (const file of files) {
      const match =
        typeof file === "string" &&
        /^([a-z0-9_-]{1,32})\.(srv|srt|srp|srl)$/.exec(file);
      if (!match || names.has(file)) throw new Problem("format");
      const [, id, ext] = match;
      const kind = ext === "srv" ? "voice" : ext === "srt" ? "tone" : "picture";
      if (
        (kind === "tone" && !/^[0-9]{2}$/.test(id)) ||
        (kind === "picture" && ext !== (width === 368 ? "srp" : "srl"))
      )
        throw new Problem("format");
      names.add(file);
      // A manually copied duplicate must never shadow the active file.
      if (!visible?.[kind].includes(id)) result[kind].push(id);
    }
    offset = next;
  } while (offset);
  for (const ids of Object.values(result)) ids.sort();
  return result;
}
