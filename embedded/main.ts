import {
  initialLanguage,
  languages,
  messages,
  rememberLanguage,
  type Lang,
} from "../src/messages";
import { readArchive } from "../src/archive";
import { checked, pixels, slug } from "../src/packing";
let lang = initialLanguage(),
  t = messages[lang],
  session = "";
const select = document.querySelector("select")!,
  section = document.querySelector("section")!,
  info = document.querySelector("p")!,
  bar = document.querySelector("progress")!;
for (const [id, title] of Object.entries(languages))
  select.add(Object.assign(new Option(id.toUpperCase(), id), { title }));
document.documentElement.dataset.srTheme = matchMedia(
  "(prefers-color-scheme: dark)",
).matches
  ? "dark"
  : "light";
select.value = lang;
select.onchange = () => {
  lang = select.value as Lang;
  rememberLanguage(lang);
  render();
};
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  parent: HTMLElement,
  label = "",
) {
  const node = document.createElement(tag);
  node.textContent = label;
  parent.append(node);
  return node;
}
async function busy(task: () => Promise<void>) {
  select.disabled = section.inert = true;
  bar.hidden = false;
  bar.removeAttribute("value");
  info.textContent = "";
  try {
    await task();
  } catch (e) {
    if (!session) login();
    info.textContent = e instanceof Error ? e.message : t.again;
  } finally {
    select.disabled = section.inert = false;
    bar.hidden = true;
  }
}
function action(parent: HTMLElement, label: string, task: () => Promise<void>) {
  const b = el("button", parent, label);
  b.onclick = () => busy(task);
  return b;
}
async function send(body: string, login = false) {
  const r = await fetch(login ? "/login" : "/api", {
    method: "POST",
    body,
    headers: { "X-Rosary": login ? "login" : session },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (r.status === 401) {
    session = "";
    throw Error(t.pinFail);
  }
  if (!r.ok) throw Error(t.again);
  const data = await r.json();
  if (!data.ok) throw Error(t.rosaryError + " " + (data.error || ""));
  return data;
}
function login() {
  document.body.classList.remove("connected");
  section.replaceChildren();
  const form = el("form", section);
  el("p", form, t.pinHelp);
  const pin = el("input", form);
  Object.assign(pin, {
    type: "password",
    inputMode: "numeric",
    pattern: "[0-9]{4}",
    placeholder: "PIN",
    maxLength: 4,
    required: true,
    autocomplete: "off",
  });
  pin.setAttribute("aria-label", "PIN");
  el("button", form, t.unlock).className = "primary";
  form.onsubmit = (e) => {
    e.preventDefault();
    busy(async () => {
      const value = pin.value;
      pin.value = "";
      session = (await send(value, true)).session;
      await list();
    });
  };
}
type Kind = "voice" | "picture" | "tone";
async function list() {
  const s = await send("status");
  const view = document.createElement("div");
  const nav = el("nav", view);
  el("strong", nav, "Smart Rosary · v" + s.fwVersion);
  action(nav, t.reload, list);
  action(nav, t.disconnect, async () => {
    try {
      await send("logout");
    } finally {
      session = "";
      login();
    }
  });
  const flash = s.flashToken + " flash ",
    sd = s.card + " ";
  const suffix = s.width === 368 ? ".srp" : ".srl";
  function line(
    prefix: string,
    kind: Kind,
    id: string,
    label: string,
    active: boolean,
    internal = false,
    archived = false,
  ) {
    const row = el("article", view);
    el("span", row, (active ? "✓ " : "") + label);
    const ref = internal ? id : kind + " " + id;
    if (s.archive === 1 && !internal) {
      action(row, archived ? t.enableAsset : t.archiveAction, async () => {
        await send(prefix + (archived ? "restore " : "archive ") + ref);
        await list();
      });
    }
    const source = prefix + (archived ? "archive-" : "");
    if (archived) el("small", row, t.archive);
    else if (!active)
      action(
        row,
        s.archive === 1 && !internal ? t.useNow : t.activate,
        async () => {
          await send(
            prefix +
              (internal ? "select " : kind === "tone" ? "tone " : "choose ") +
              ref,
          );
          await list();
        },
      );
    else if (!internal && kind !== "tone")
      action(
        row,
        kind === "picture" ? t.internalImage : t.internalVoice,
        async () => {
          await send(prefix + "choose " + kind + " .");
          await list();
        },
      );
    action(row, t.backup, async () => {
      try {
        const { size } = await send(source + "read " + ref);
        if (!(size > 4 && size <= 1600000)) throw Error(t.invalid);
        const bytes = new Uint8Array(size);
        for (let i = 0; i < size;) {
          const chunk = atob((await send(prefix + "get " + i)).data);
          if (!chunk.length) throw Error(t.invalid);
          for (const c of chunk) bytes[i++] = c.charCodeAt(0);
          bar.value = i / size;
        }
        const crc = checked(bytes.subarray(0, -4));
        if (!bytes.slice(-4).every((x, i) => crc[size - 4 + i] === x))
          throw Error(t.checksum);
        const a = el("a", row);
        a.href = URL.createObjectURL(new Blob([bytes]));
        a.download = label;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        a.remove();
      } catch (e) {
        await send(prefix + "abort").catch(() => {});
        throw e;
      }
    });
    action(row, t.remove, async () => {
      if (confirm((internal ? t.deleteInternal : t.deleteCard) + " " + label)) {
        await send(source + "delete " + ref);
        await list();
      }
    });
  }
  function uploader(prefix: string, internal: boolean) {
    const box = el("article", view);
    const files = el("input", box);
    files.type = "file";
    files.accept = ".png,.jpg,.jpeg," + suffix + (internal ? "" : ",.srv,.srt");
    files.setAttribute("aria-label", t.add);
    el("small", box, files.accept);
    let direct: HTMLInputElement | undefined;
    if (s.archive === 1 && !internal) {
      const label = el("label", box);
      direct = el("input", label);
      direct.type = "checkbox";
      label.append(t.archiveUpload);
      el("small", box, t.archiveNote);
    }
    action(box, t.transfer, async () => {
      const f = files.files?.[0];
      if (!f || f.size > 16000000) throw Error(t.invalid);
      const ext = f.name.slice(f.name.lastIndexOf(".")).toLowerCase();
      if (!files.accept.split(",").includes(ext)) throw Error(t.incompatible);
      const id = slug(
        f.name
          .slice(0, -ext.length)
          .toLowerCase()
          .replace(/[^a-z0-9_-]+/g, "-"),
      );
      const kind =
        ext === ".srv" ? "voice" : ext === ".srt" ? "tone" : "picture";
      let data: Uint8Array;
      if ([".png", ".jpg", ".jpeg"].includes(ext)) {
        const bmp = await createImageBitmap(f);
        const canvas = document.createElement("canvas");
        const w = (canvas.width = s.width),
          h = (canvas.height = 816 - w);
        const scale = Math.max(w / bmp.width, h / bmp.height);
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(
          bmp,
          (w - bmp.width * scale) / 2,
          (h - bmp.height * scale) / 2,
          bmp.width * scale,
          bmp.height * scale,
        );
        bmp.close();
        data = pixels(ctx.getImageData(0, 0, w, h).data, w, h);
      } else data = new Uint8Array(await f.arrayBuffer());
      await send(
        prefix +
          (direct?.checked ? "archive-begin " : "begin ") +
          (internal ? "" : kind + " ") +
          id +
          " " +
          data.length,
      );
      try {
        for (let i = 0; i < data.length;) {
          const chunk = data.subarray(i, i + 2304);
          const { offset } = await send(
            prefix + "data " + i + " " + btoa(String.fromCharCode(...chunk)),
          );
          if (offset !== i + chunk.length) throw Error(t.invalid);
          i = offset;
          bar.value = i / data.length;
        }
        await send(prefix + "save");
      } catch (e) {
        await send(prefix + "abort").catch(() => {});
        throw e;
      }
      await list();
    }).className = "primary";
  }
  el(
    "h2",
    view,
    t.card +
      " · " +
      (s.card !== undefined
        ? Math.floor(s.free / 1048576) + " MiB " + t.free
        : t.notReady),
  );
  if (s.card !== undefined) {
    uploader(sd, false);
    for (const kind of ["picture", "voice"] as const) {
      el("h3", view, t[kind]);
      for (let p = 0; p * 10 < s[kind + "s"]; p++) {
        for (const id of (await send(kind + "s " + p)).ids)
          line(
            sd,
            kind,
            id,
            id + (kind === "picture" ? suffix : ".srv"),
            id === s[kind],
          );
      }
    }
    el("h3", view, t.tone);
    for (let i = 0; i < 32; i++)
      if (s.tones & (1 << i)) {
        const id = String(i).padStart(2, "0");
        line(sd, "tone", id, id + ".srt", i === s.soundTheme);
      }
    if (s.archive === 1) {
      const files = await readArchive((cmd) => send(sd + cmd), s.width);
      el("h3", view, t.archive);
      for (const kind of ["picture", "voice", "tone"] as const)
        for (const id of files[kind])
          line(
            sd,
            kind,
            id,
            id +
              (kind === "picture"
                ? suffix
                : kind === "voice"
                  ? ".srv"
                  : ".srt"),
            false,
            false,
            true,
          );
    }
  }
  el("h2", view, t.internal);
  uploader(flash, true);
  for (const f of (await send(flash + "list")).files)
    line(
      flash,
      "picture",
      f.handle,
      f.key + suffix,
      !s.picture && f.selected,
      true,
    );
  const audio = el("details", view);
  el("summary", audio, t.partition + " · USB");
  for (const f of (await send(flash + "audio")).files)
    el("p", audio, f.name + " · " + f.size + " B");
  section.replaceChildren(view);
  document.body.classList.add("connected");
}
const mode = document.querySelector<HTMLButtonElement>("#sr-mode")!;
function updateTheme() {
  const dark = document.documentElement.dataset.srTheme === "dark";
  mode.textContent = dark ? "☀" : "☾";
  mode.setAttribute("aria-label", dark ? t.light : t.dark);
}
mode.onclick = () => {
  document.documentElement.dataset.srTheme =
    document.documentElement.dataset.srTheme === "dark" ? "light" : "dark";
  updateTheme();
};
function render() {
  updateTheme();
  document.documentElement.lang = lang;
  document.querySelector<HTMLAnchorElement>(".sr-home")!.href =
    "https://drlechk.github.io/smartrosary/" + lang + ".html";
  select.setAttribute("aria-label", t.language);
  info.textContent = "";
  if (session) busy(list);
  else login();
}
render();
