// Dev-only: tests create only explicitly labelled events in the configured secondary calendar.
import { randomUUID } from "node:crypto";
import { googleBusySlots, googleSession, CalendarUnavailable } from "./google-availability";
import { CONSULTATION_MINUTES } from "./appointment-policy";
import type { Reservation } from "./local-reservations";

export class CalendarSlotOccupied extends Error {}
export class ConferencePending extends Error {}
export class ConferenceFailed extends Error {}

type GoogleSession = { calendarId: string; token: string };
type GoogleEvent = {
  id?: string;
  status?: string;
  start?: { dateTime?: string };
  end?: { dateTime?: string };
  extendedProperties?: { private?: Record<string, string> };
  conferenceData?: {
    createRequest?: { status?: { statusCode?: string } };
    entryPoints?: { entryPointType?: string; uri?: string }[];
  };
};

const baseUrl = (session: GoogleSession) => "https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(session.calendarId) + "/events";
async function eventRequest(session: GoogleSession, request: typeof fetch, url: string, init: RequestInit = {}) {
  if (process.env.NODE_ENV !== "development" && process.env.NODE_ENV !== "test") throw new CalendarUnavailable();
  return request(url, {
    ...init,
    headers: { "Content-Type":"application/json", Authorization:"Bearer " + session.token },
    cache:"no-store", signal:AbortSignal.timeout(8000),
  });
}

function validEvent(event: GoogleEvent, reservation: Reservation, eventId: string) {
  if (event.id !== eventId || event.status === "cancelled" ||
    event.extendedProperties?.private?.fourbridgesReservation !== reservation.id ||
    Date.parse(event.start?.dateTime || "") !== reservation.time ||
    Date.parse(event.end?.dateTime || "") !== reservation.time + CONSULTATION_MINUTES*60000) {
    throw new CalendarUnavailable();
  }
  return event;
}

function readMeet(event: GoogleEvent) {
  const status = event.conferenceData?.createRequest?.status?.statusCode;
  if (status === "failure") throw new ConferenceFailed();
  const link = event.conferenceData?.entryPoints?.find(x=>x.entryPointType==="video")?.uri;
  if (typeof link === "string" && /^https:\/\/meet\.google\.com\/[a-z0-9-]+$/i.test(link)) return link;
  throw new ConferencePending();
}

export async function ensureTestEvent(
  reservation: Reservation, eventId: string, session: GoogleSession, markAttempted: () => void,
  request: typeof fetch = fetch, delay: (ms:number)=>Promise<void> = ms => new Promise(resolve=>setTimeout(resolve,ms))
) {
  if (!/^[^\s@]{1,200}@group\.calendar\.google\.com$/i.test(session.calendarId) ||
      eventId !== "fb" + reservation.id.replace(/-/g,"")) throw new CalendarUnavailable();
  const url = baseUrl(session) + "/" + encodeURIComponent(eventId);
  async function getEvent() {
    const response = await eventRequest(session, request, url);
    if (response.status === 404) return null;
    if (!response.ok) throw new CalendarUnavailable();
    return validEvent(await response.json(), reservation, eventId);
  }
  let event = await getEvent();
  if (!event) {
    if (reservation.time <= Date.now()) throw new CalendarSlotOccupied();
    if ((await googleBusySlots([reservation.time],request,session.calendarId)).length) throw new CalendarSlotOccupied();
    const payload = {
      id:eventId,
      summary:reservation.mode==="video" ? "[TEST] Four Bridges · Videollamada" : "[TEST] Four Bridges · Teléfono",
      description:"Prueba del sistema de reservas. No corresponde a un cliente ni a una cita comercial.",
      start:{dateTime:new Date(reservation.time).toISOString(),timeZone:"Europe/Madrid"},
      end:{dateTime:new Date(reservation.time+CONSULTATION_MINUTES*60000).toISOString(),timeZone:"Europe/Madrid"},
      transparency:"opaque", visibility:"private",
      extendedProperties:{private:{fourbridgesReservation:reservation.id}},
      ...(reservation.mode==="video" ? { conferenceData:{createRequest:{
        requestId:eventId, conferenceSolutionKey:{type:"hangoutsMeet"},
      }}} : {}),
    };
    // Persist the intent before the first possible external write. A timeout can be ambiguous.
    markAttempted();
    const response = await eventRequest(session,request,baseUrl(session)+"?sendUpdates=none&conferenceDataVersion=1",{
      method:"POST",body:JSON.stringify(payload),
    });
    if (response.status===409) {
      event=await getEvent();
      if (!event) throw new CalendarUnavailable();
    } else {
      if (!response.ok) throw new CalendarUnavailable();
      event=validEvent(await response.json(),reservation,eventId);
    }
  } else {
    // Conservatively retain the claim if an existing event is found after a previous interrupted attempt.
    markAttempted();
    // An explicitly retried failed conference gets a fresh request ID on the *same* event.
    if (reservation.mode==="video" && event.conferenceData?.createRequest?.status?.statusCode==="failure") {
      const response=await eventRequest(session,request,url+"?sendUpdates=none&conferenceDataVersion=1",{
        method:"PATCH",body:JSON.stringify({conferenceData:{createRequest:{
          requestId:randomUUID(),conferenceSolutionKey:{type:"hangoutsMeet"},
        }}}),
      });
      if (!response.ok) throw new CalendarUnavailable();
      event=validEvent(await response.json(),reservation,eventId);
    }
  }
  if (reservation.mode==="phone") return { eventId, meetUrl:"" };
  for (let attempt=0;attempt<4;attempt++) {
    try { return { eventId, meetUrl:readMeet(event) }; }
    catch(error) {
      if (!(error instanceof ConferencePending) || attempt===3) throw error;
      await delay(1100);
      const refreshed=await getEvent();
      if (!refreshed) throw new CalendarUnavailable();
      event=refreshed;
    }
  }
  throw new ConferencePending();
}

export { googleSession };
