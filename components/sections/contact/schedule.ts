import { CONSULTATION_MINUTES, scheduleDays, validAppointmentTime } from "../../../lib/appointment-policy";

const words = {
  es: ["Elige tu horario preferido", "Calendario Google de prueba · Lun a vie, 13:00–20:00 en Madrid. 50 min de consulta y 10 min de descanso.", "Google Meet", "Teléfono", "Días anteriores", "Días siguientes", "Hora local", "Solo consulta, sin horario"],
  pt: ["Escolha o horário de preferência", "Google Calendar de teste · Seg a sex, das 13h às 20h em Madri. 50 min de consulta e 10 min de intervalo.", "Google Meet", "Telefone", "Dias anteriores", "Próximos dias", "Hora local", "Consulta sem horário"],
  en: ["Choose a preferred time", "Google test calendar · Mon–Fri, 13:00–20:00 Madrid time. 50 min consultation, 10 min break.", "Google Meet", "Phone", "Previous days", "Next days", "Local time", "Enquiry without a time"],
};

export type Selection = { time: number; duration: number; mode: "video" | "phone"; label: string };
export function mountSchedule(root: HTMLElement, locale: string, notify?: (item: Selection | null) => void, production=false) {
  const lang = locale === "pt" || locale === "en" ? locale : "es";
  const t = words[lang];
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const date = new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", month: "short", timeZone: zone });
  const clock = new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit", timeZone: zone });
  const duration = CONSULTATION_MINUTES;
  let day = 0, selected = 0, mode = 2;
  let active = true;
  let requestVersion = 0;
  let busyTimes = new Set<number>();
  let ready = false;
  const occupied = lang === "es" ? "Ocupado" : lang === "pt" ? "Ocupado" : "Taken";
  const unavailable = lang === "es" ? "No se pudo consultar Google Calendar. Los horarios están bloqueados hasta recuperar la conexión." : lang === "pt" ? "Não foi possível consultar o Google Calendar. Os horários estão bloqueados até recuperar a conexão." : "Could not load Google Calendar. Times are blocked until the connection is restored.";
  const waiting = lang === "es" ? "Consultando disponibilidad…" : lang === "pt" ? "Consultando disponibilidade…" : "Checking availability…";
  let availabilityError = false;
  const refreshText = lang === "es" ? "Actualizar horarios" : lang === "pt" ? "Atualizar horários" : "Refresh times";
  const days = scheduleDays(Date.now(), zone);
  function sync() {
    notify?.(selected ? {
      time: selected, duration, mode: mode === 2 ? "video" : "phone",
      label: [date.format(selected), clock.format(selected) + "–" + clock.format(selected + duration * 60000), zone, t[mode], duration + " min"].join(" · "),
    } : null);
  }
  const node = (parent: HTMLElement, tag: string, text = "") => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  function button(parent: HTMLElement, text: string, action: () => void, pressed?: boolean) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = text;
    if (pressed !== undefined) el.setAttribute("aria-pressed", String(pressed));
    el.onclick = action;
    parent.append(el);
    return el;
  }
  function draw() {
    root.replaceChildren();
    node(root, "strong", t[0]);
    node(root, "small", production?(lang==="es"?"Lun a vie, 13:00–20:00 en Madrid · 50 min de consulta y 10 min de descanso.":lang==="pt"?"Seg a sex, das 13h às 20h em Madri · 50 min de consulta e 10 min de intervalo.":"Mon–Fri, 13:00–20:00 Madrid time · 50 min consultation, 10 min break."):t[1]);
    node(root, "p", t[6] + " · " + zone);
    if (!ready) node(root, "p", availabilityError ? unavailable : waiting);
    button(node(root, "div"), refreshText, () => { void refreshAvailability(); });
    const modes = node(root, "div");
    for (const id of [2, 3]) button(modes, t[id], () => {
      mode = id; sync(); draw(); (root.querySelectorAll("button")[id - 1])?.focus();
    }, mode === id);
    const dates = node(root, "div");
    dates.className = "fb-dates";
    const start = Math.floor(day / 3) * 3;
    const pick = (index: number) => {
      day = index; selected = 0; sync(); draw();
      root.querySelector<HTMLButtonElement>(".fb-dates [aria-pressed=true]")?.focus();
    };
    const prev = button(dates, "‹", () => pick(start - 3));
    prev.setAttribute("aria-label", t[4]);
    prev.disabled = start === 0;
    days.slice(start, start + 3).forEach((times, i) => {
      button(dates, date.format(times[0]), () => pick(start + i), start + i === day);
    });
    const next = button(dates, "›", () => pick(start + 3));
    next.setAttribute("aria-label", t[5]);
    next.disabled = start + 3 >= days.length;
    const slots = node(root, "div");
    slots.className = "fb-times";
    for (const time of days[day] ?? []) {
      const slot = button(slots, clock.format(time), () => {
        if (!ready || busyTimes.has(time) || !validAppointmentTime(time)) return;
        selected = time; sync(); draw();
        root.querySelector<HTMLButtonElement>(".fb-times [aria-pressed=true]")?.focus();
      }, selected === time);
      slot.disabled = !ready || !validAppointmentTime(time) || busyTimes.has(time);
      if (busyTimes.has(time)) {
        slot.textContent = clock.format(time) + " · " + occupied;
        slot.setAttribute("aria-pressed", "false");
      }
    }
    if (selected) button(node(root, "div"), t[7], () => {
      selected = 0;
      sync();
      draw();
      root.querySelector<HTMLButtonElement>(".fb-times button")?.focus();
    });
  }
  async function refreshAvailability() {
    const version = ++requestVersion;
    ready = false;
    availabilityError = false;
    if (active) draw();
    try {
      const response = await fetch(production?"/api/booking/availability":"/api/local-availability", { cache: "no-store" });
      const json = await response.json();
      if (!response.ok || json.source !== (production?"google-booking":"google-test") || !Array.isArray(json.busyTimes)) throw new Error();
      if (!active || version !== requestVersion) return;
      busyTimes = new Set<number>(json.busyTimes);
      ready = true;
      if(selected && busyTimes.has(selected)){selected=0;sync();}
      availabilityError = false;
    } catch {
      if (!active || version !== requestVersion) return;
      ready = false;
      availabilityError = true;
    }
    if (active) draw();
  }
  draw();
  void refreshAvailability();
  const resetSelection=()=>{selected=0;sync();draw();};
  window.addEventListener("fourbridges:booking-reset",resetSelection);
  window.addEventListener("fourbridges:reservations-changed", refreshAvailability);
  window.addEventListener("focus", refreshAvailability);
  return () => {
    active = false;
    window.removeEventListener("fourbridges:booking-reset",resetSelection);
    window.removeEventListener("fourbridges:reservations-changed", refreshAvailability);
    window.removeEventListener("focus", refreshAvailability);
    root.replaceChildren();
  };
}
