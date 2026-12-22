const words = {
  es: ["Simular una cita", "Solo en esta pestaña · Sin reservas ni avisos reales", "Videollamada", "Teléfono", "Días anteriores", "Días siguientes", "Confirmar simulación", "Cita simulada", "Cambiar fecha", "Cancelar simulación", "Guardar cambio", "Mantener cita", "Simulación cancelada", "Elige otro horario", "Horario local"],
  pt: ["Simular agendamento", "Apenas nesta aba · Sem reservas ou avisos reais", "Videochamada", "Telefone", "Dias anteriores", "Próximos dias", "Confirmar simulação", "Agendamento simulado", "Alterar data", "Cancelar simulação", "Salvar alteração", "Manter horário", "Simulação cancelada", "Escolha outro horário", "Horário local"],
  en: ["Try scheduling", "This tab only · No real booking or notifications", "Video call", "Phone", "Previous days", "Next days", "Confirm simulation", "Simulated appointment", "Reschedule", "Cancel simulation", "Save changes", "Keep appointment", "Simulation cancelled", "Choose another time", "Local time"],
};

export function scheduleDays(now: number, zone: string) {
  const office = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid", weekday: "short", hour: "2-digit", hourCycle: "h23",
  });
  const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: zone });
  const days = new Map<string, number[]>();
  const hour = 3600000;
  // Generate absolute instants and group by the visitor's calendar day.
  for (let time = Math.ceil((now + hour) / hour) * hour; time < now + 22 * 24 * hour; time += hour) {
    const parts = office.formatToParts(time);
    const day = parts.find(p => p.type === "weekday")?.value;
    const h = Number(parts.find(p => p.type === "hour")?.value);
    if (day === "Sat" || day === "Sun" || ![9, 10, 12, 14, 15, 16].includes(h)) continue;
    const key = calendar.format(time);
    if (!days.has(key)) days.set(key, []);
    days.get(key)?.push(time);
  }
  return Array.from(days.values()).slice(0, 15);
}

type Booking = { time: number; mode: number };
const key = "fb-preview-appointment-v1";
export function mountSchedule(root: HTMLElement, locale: string) {
  const lang = locale === "pt" || locale === "en" ? locale : "es";
  const t = words[lang];
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const date = new Intl.DateTimeFormat(lang, { weekday: "short", day: "numeric", month: "short", timeZone: zone });
  const clock = new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit", timeZone: zone });
  const days = scheduleDays(Date.now(), zone);
  let saved: Booking | null = null;
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null");
    if (value && Number.isSafeInteger(value.time) && value.time > Date.now() && [2,3].includes(value.mode)) {
      saved = value;
    } else sessionStorage.removeItem(key);
  } catch { /* Storage is optional in private browsing. */ }
  let editing = false, day = 0, selected = 0, mode = saved?.mode ?? 2;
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
  function save(next: Booking | null) {
    saved = next;
    try {
      if (next) sessionStorage.setItem(key, JSON.stringify(next));
      else sessionStorage.removeItem(key);
    } catch { /* Continue in memory. */ }
    editing = false;
    selected = 0;
    draw(next ? "" : t[12], true);
  }
  function draw(notice = "", focus = false) {
    root.replaceChildren();
    const heading = node(root, "strong", notice || (saved && !editing ? t[7] : t[0]));
    heading.tabIndex = -1;
    if (focus) heading.focus({preventScroll: true});
    node(root, "small", t[1]);
    node(root, "p", t[14] + " · " + zone + " · 30 min");
    if (saved && !editing) {
      node(root, "h4", date.format(saved.time) + " · " + clock.format(saved.time) + " · " + t[saved.mode]);
      const row = node(root, "div");
      button(row, t[8], () => {
        editing = true;
        mode = saved?.mode ?? 2;
        day = Math.max(0, days.findIndex(d => d.includes(saved?.time ?? 0)));
        draw("", true);
      });
      button(row, t[9], () => save(null));
      return;
    }
    const modes = node(root, "div");
    for (const id of [2, 3]) button(modes, t[id], () => {
      mode = id; draw(); (root.querySelectorAll("button")[id - 2])?.focus();
    }, mode === id);
    const dates = node(root, "div");
    dates.className = "fb-dates";
    const start = Math.floor(day / 3) * 3;
    const pick = (index: number) => {
      day = index; selected = 0; draw();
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
    for (const time of days[day]) {
      const slot = button(slots, clock.format(time), () => {
        selected = time; draw();
        root.querySelector<HTMLButtonElement>(".fb-times [aria-pressed=true]")?.focus();
      }, selected === time);
      slot.disabled = time <= Date.now() || time === saved?.time;
    }
    const actions = node(root, "div");
    const submit = button(actions, editing ? t[10] : t[6], () => {
      if (selected <= Date.now() || selected === saved?.time || !days[day].includes(selected)) {
        selected = 0; draw(t[13], true); return;
      }
      save({time: selected, mode});
    });
    submit.className = "fb-confirm";
    submit.disabled = !selected;
    if (editing) button(actions, t[11], () => { editing = false; selected = 0; draw("", true); });
  }
  draw();
  return () => root.replaceChildren();
}
