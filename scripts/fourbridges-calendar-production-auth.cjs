// Julia only: one-time official Calendar authorization on her own machine. Reads free/busy; never creates events.
const { readFileSync, writeFileSync, renameSync, existsSync } = require("node:fs");
const { join } = require("node:path");
const { createServer } = require("node:http");
const { randomBytes, createHash, timingSafeEqual } = require("node:crypto");
const { createInterface } = require("node:readline/promises");
const { spawnSync } = require("node:child_process");

const scopes = ["https://www.googleapis.com/auth/calendar.events.freebusy","https://www.googleapis.com/auth/calendar.events.owned"];
const scope = scopes.join(" ");
const dir = join(process.cwd(), ".fourbridges-local");
const output = join(dir, "production-calendar-token.json");
const credentialPath = join(dir, "production-calendar-oauth.json");
const tokenEndpoint = "https://oauth2.googleapis.com/token";

function git(args) { return spawnSync("git", args, { encoding: "utf8" }); }
function verifyLocalCheckout() {
  const prefix = git(["rev-parse", "--show-prefix"]);
  if (prefix.status || prefix.stdout.trim() || /FourBridges-(Demo|Visual)/i.test(process.cwd())) {
    throw new Error("Abre la raíz de tu copia privada de FourBridges.");
  }
  for (const file of ["production-calendar-oauth.json", "production-calendar-token.json", "production-calendar-token.tmp"]) {
    const path = ".fourbridges-local/" + file;
    if (git(["check-ignore", "-q", "--", path]).status !== 0 ||
        git(["ls-files", "--", path]).stdout.trim()) {
      throw new Error("Las credenciales deben estar excluidas de Git. No se realizará la autorización.");
    }
  }
}

async function authorize(client) {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomBytes(32).toString("base64url");
  let resolveCode, rejectCode;
  const codePromise = new Promise((resolve, reject) => { resolveCode = resolve; rejectCode = reject; });
  let completed = false;
  const server = createServer((req, res) => {
    res.setHeader("Content-Type","text/plain; charset=utf-8");
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Referrer-Policy","no-referrer");
    const local = new URL(req.url || "/", "http://127.0.0.1");
    if (req.method !== "GET" || local.pathname !== "/" || completed) {
      res.writeHead(404); res.end("No disponible."); return;
    }
    const returned = local.searchParams.get("state") || "";
    const same = Buffer.byteLength(returned) === Buffer.byteLength(state) &&
      timingSafeEqual(Buffer.from(returned), Buffer.from(state));
    if (!same) {
      res.writeHead(400); res.end("Solicitud inválida."); return;
    }
    const code = local.searchParams.get("code");
    if (!code || local.searchParams.has("error")) {
      completed = true;
      res.writeHead(400); res.end("Autorización cancelada. Vuelve a PowerShell.");
      rejectCode(new Error("No se autorizó el acceso."));
      return;
    }
    completed = true;
    res.end("Autorización recibida. Puedes cerrar esta pestaña y volver a PowerShell.");
    resolveCode(code);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const timer = setTimeout(() => rejectCode(new Error("Tiempo de autorización agotado.")), 300000);
  const redirect = "http://127.0.0.1:" + server.address().port;
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: client.client_id, redirect_uri: redirect, response_type: "code",
    scope, access_type: "offline", prompt: "consent select_account", state,
    code_challenge: challenge, code_challenge_method: "S256",
  });
  console.log("\nAbre esta dirección en tu navegador y autoriza con la cuenta administradora oficial de Four Bridges (solo Julia o la persona autorizada):\n");
  console.log(url.toString() + "\n");
  try {
    const code = await codePromise;
    const response = await fetch(tokenEndpoint, {
      method: "POST",
      body: new URLSearchParams({
        client_id: client.client_id, client_secret: client.client_secret,
        code, code_verifier: verifier, redirect_uri: redirect, grant_type: "authorization_code",
      }),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(15000),
    });
    const data = await response.json();
    if (!response.ok || typeof data.refresh_token !== "string" || !data.refresh_token ||
        typeof data.access_token !== "string" || !data.access_token ||
        !scopes.every(s => String(data.scope || "").split(/\s+/).includes(s))) {
      throw new Error("Google no entregó autorización offline con el permiso necesario. Revisa el cliente OAuth y los usuarios de prueba.");
    }
    return data;
  } finally {
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();
  }
}

async function main() {
  verifyLocalCheckout();
  if (!existsSync(credentialPath)) throw new Error("Falta .fourbridges-local/production-calendar-oauth.json.");
  let credentials;
  try {
    credentials = JSON.parse(readFileSync(credentialPath, "utf8").replace(/^\uFEFF/, "")).installed;
  } catch {
    throw new Error("El JSON de credenciales no es válido.");
  }
  if (!credentials || typeof credentials.client_id !== "string" ||
      !credentials.client_id.endsWith(".apps.googleusercontent.com") ||
      typeof credentials.client_secret !== "string" || !credentials.client_secret) {
    throw new Error("Descarga las credenciales de un cliente OAuth de tipo Aplicación de escritorio.");
  }
  const input = createInterface({ input: process.stdin, output: process.stdout });
  let calendarId;
  try {
    console.log("Exclusivamente para la persona administradora de Four Bridges. No uses una cuenta personal de prueba.");
    if((await input.question("Escribe FOURBRIDGES OFICIAL para continuar: ")).trim()!=="FOURBRIDGES OFICIAL")throw Error("Autorización cancelada.");
    calendarId = (await input.question("Pega el ID exacto del calendario oficial exclusivo: ")).trim();
  } finally {
    input.close();
  }
  if (!/^[^\s@<>,;:"\\]+@[^\s@<>,;:"\\]+\.[^\s@<>,;:"\\]+$/.test(calendarId)) {
    throw new Error("Usa el identificador real del calendario, no la palabra primary.");
  }
  const data = await authorize(credentials);
  // Before saving the token, validate that the selected official calendar can be read.
  const now = Date.now();
  const response = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    headers: { "Content-Type":"application/json", Authorization:"Bearer " + data.access_token },
    body: JSON.stringify({ timeMin:new Date(now).toISOString(),
      timeMax:new Date(now + 3600000).toISOString(), items:[{id:calendarId}] }),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  const calendar = result?.calendars?.[calendarId];
  if (!response.ok || !calendar || calendar.errors?.length || !Array.isArray(calendar.busy)) {
    throw new Error("No se pudo consultar el calendario oficial. Comprueba el ID y la cuenta de Google elegida.");
  }
  const temp = join(dir,"production-calendar-token.tmp");
  writeFileSync(temp, JSON.stringify({ calendarId, refreshToken:data.refresh_token, scope }, null, 2), {mode:0o600});
  renameSync(temp, output);
  console.log("Conexión correcta con Google Calendar oficial. No se creó ningún evento.");
  console.log("El token se guardó en .fourbridges-local/production-calendar-token.json. Copia los valores directamente a las variables Secret en Vercel cuando se autorice la activación. No compartas el archivo.");
}

main().catch(error => {
  // Avoid printing Google responses or credentials to the console.
  console.error("No se pudo completar la conexión:", error instanceof Error ? error.message : "Error desconocido");
  process.exitCode = 1;
});
