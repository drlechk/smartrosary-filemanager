import { Problem } from "../src/messages";
import { errors, type Packet } from "../src/serial";

// The access point accepts only the media protocol and read-only status.
export class WifiWire {
  private session = "";
  private constructor(private lost: () => void) {}

  static async open(pin: string, lost: () => void) {
    const wire = new WifiWire(lost);
    const { session } = await wire.send(pin, true);
    if (typeof session !== "string" || !session) throw new Problem("pinFail");
    wire.session = session;
    return wire;
  }

  private async send(body: string, login = false): Promise<Packet> {
    if (!login && !this.session) throw new Problem("expired");
    const response = await fetch(login ? "/login" : "/api", {
      method: "POST",
      body,
      headers: { "X-Rosary": login ? "login" : this.session },
      cache: "no-store",
      keepalive: body === "logout",
      signal: AbortSignal.timeout(20000),
    });
    if (response.status === 401) {
      this.session = "";
      if (!login) this.lost();
      throw new Problem("pinFail");
    }
    if (!response.ok) throw new Problem("again");
    const data: Packet = await response.json();
    if (!data.ok)
      throw new Problem(errors[String(data.error)] ?? "rosaryError");
    return data;
  }

  async json(cmd: string, params: Packet = {}) {
    switch (cmd) {
      case "device.status.get":
        return this.send("device");
      case "sd.backup":
        return this.send("backup "+params.card+" "+params.op+(params.id?" "+params.id:""));
      case "sd.get":
        return this.send("status");
      case "sd.voices":
      case "sd.pictures":
        return this.send(cmd.slice(3) + " " + params.page);
      default:
        throw new Problem("unsupported");
    }
  }

  file(token: number, args: string) {
    return this.send(token + " " + args);
  }

  async close() {
    if (!this.session) return;
    const pending = this.send("logout");
    this.session = "";
    await pending.catch(() => {});
  }
}
