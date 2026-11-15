// Cloudflare Worker: receives the popup image from the Mandulas admin page
// and uploads it to the FTP server as popup.jpg.
//
// Settings (Worker > Settings > Variables and Secrets):
//   ADMIN_PASSWORD  (secret)  password for the admin page
//   FTP_HOST                  e.g. ftp.yoursite.hu  (the real server, not a Cloudflare-proxied name)
//   FTP_PORT                  usually 21
//   FTP_USER
//   FTP_PASS        (secret)
//   FTP_DIR                   folder on the server, e.g. /public_html/popup
//   FTP_TLS                   "true" for explicit FTPS, "false" for plain FTP
//   ALLOWED_ORIGIN            exact origin of the site, e.g. https://yoursite.hu (no trailing slash)

import { connect } from "cloudflare:sockets";

const MAX_BYTES = 5 * 1024 * 1024;

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== "POST") {
      return json({ error: "Method not allowed" }, 405, cors);
    }
    if (!(await passwordOk(request, env))) {
      return json({ error: "Wrong password" }, 401, cors);
    }

    const { pathname } = new URL(request.url);

    if (pathname === "/check") {
      return json({ ok: true }, 200, cors);
    }
    if (pathname !== "/upload") {
      return json({ error: "Not found" }, 404, cors);
    }

    const declared = Number(request.headers.get("Content-Length") || 0);
    if (declared > MAX_BYTES) {
      return json({ error: "Image is too large (max 5 MB)" }, 413, cors);
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_BYTES) {
      return json({ error: "Image is empty or too large (max 5 MB)" }, 413, cors);
    }
    if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) {
      return json({ error: "File is not a JPEG" }, 400, cors);
    }

    try {
      await uploadViaFtp(env, bytes);
      return json({ ok: true }, 200, cors);
    } catch (err) {
      console.error("FTP upload failed:", err && err.message);
      return json({ error: "Upload to the server failed" }, 502, cors);
    }
  },
};

/* ---------- helpers ---------- */

function corsHeaders(request, env) {
  const headers = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Admin-Password",
    "Vary": "Origin",
  };
  if (env.ALLOWED_ORIGIN && request.headers.get("Origin") === env.ALLOWED_ORIGIN) {
    headers["Access-Control-Allow-Origin"] = env.ALLOWED_ORIGIN;
  }
  return headers;
}

function json(body, status, cors) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...cors },
  });
}

const sha256 = async (text) =>
  new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  );

async function passwordOk(request, env) {
  if (!env.ADMIN_PASSWORD) return false;

  let given = "";
  try {
    given = decodeURIComponent(request.headers.get("X-Admin-Password") || "");
  } catch {
    return false;
  }

  // Compare hashes so the comparison time doesn't depend on where they differ.
  const [a, b] = await Promise.all([sha256(given), sha256(env.ADMIN_PASSWORD)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/* ---------- minimal FTP client over Workers TCP sockets ---------- */

class FtpControl {
  constructor(socket) {
    this.socket = socket;
    this.reader = socket.readable.getReader();
    this.writer = socket.writable.getWriter();
    this.buffer = "";
    this.decoder = new TextDecoder();
    this.encoder = new TextEncoder();
  }

  async readLine() {
    while (true) {
      const end = this.buffer.indexOf("\r\n");
      if (end !== -1) {
        const line = this.buffer.slice(0, end);
        this.buffer = this.buffer.slice(end + 2);
        return line;
      }
      const { value, done } = await this.reader.read();
      if (done) throw new Error("FTP connection closed unexpectedly");
      this.buffer += this.decoder.decode(value, { stream: true });
    }
  }

  // Replies look like "230 Logged in" or, for several lines, "230-..." ... "230 ..."
  async readReply() {
    let line = await this.readLine();
    const code = line.slice(0, 3);
    if (line[3] === "-") {
      do {
        line = await this.readLine();
      } while (!line.startsWith(code + " "));
    }
    return { code: parseInt(code, 10), text: line };
  }

  async send(command) {
    await this.writer.write(this.encoder.encode(command + "\r\n"));
    return this.readReply();
  }

  upgradeToTls() {
    this.reader.releaseLock();
    this.writer.releaseLock();
    return new FtpControl(this.socket.startTls());
  }
}

function expect(reply, codes, step) {
  if (!codes.includes(reply.code)) {
    throw new Error(`${step} failed: ${reply.text}`);
  }
  return reply;
}

async function uploadViaFtp(env, bytes) {
  const host = env.FTP_HOST;
  const port = Number(env.FTP_PORT || 21);
  const useTls = env.FTP_TLS === "true";
  const secureTransport = useTls ? "starttls" : "off";

  let ctrl = new FtpControl(connect({ hostname: host, port }, { secureTransport }));

  try {
    expect(await ctrl.readReply(), [220], "Greeting");

    if (useTls) {
      expect(await ctrl.send("AUTH TLS"), [234], "AUTH TLS");
      ctrl = ctrl.upgradeToTls();
      expect(await ctrl.send("PBSZ 0"), [200], "PBSZ");
      expect(await ctrl.send("PROT P"), [200], "PROT");
    }

    const user = await ctrl.send(`USER ${env.FTP_USER}`);
    if (user.code === 331) {
      expect(await ctrl.send(`PASS ${env.FTP_PASS}`), [230], "Login");
    } else {
      expect(user, [230], "Login");
    }

    expect(await ctrl.send("TYPE I"), [200], "TYPE I");
    expect(await ctrl.send(`CWD ${env.FTP_DIR}`), [250], "CWD");

    // Passive mode: the server tells us which port to open for the file data.
    const pasv = expect(await ctrl.send("PASV"), [227], "PASV");
    const m = pasv.text.match(/(\d+),(\d+),(\d+),(\d+),(\d+),(\d+)/);
    if (!m) throw new Error("Could not read the PASV reply");
    const dataPort = Number(m[5]) * 256 + Number(m[6]);

    // Use the control host, not the IP in the reply (it's often an internal address).
    let data = connect({ hostname: host, port: dataPort }, { secureTransport });

    expect(await ctrl.send("STOR popup.jpg"), [125, 150], "STOR");
    if (useTls) data = data.startTls();

    const writer = data.writable.getWriter();
    await writer.write(bytes);
    await writer.close();

    expect(await ctrl.readReply(), [226, 250], "Transfer");
    await ctrl.send("QUIT").catch(() => {});
  } finally {
    try {
      ctrl.socket.close();
    } catch {
      /* already closed */
    }
  }
}
