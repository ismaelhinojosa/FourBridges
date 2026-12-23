// Test-only database. Stores a fictitious display name for personalized mail; no client email, phone or message.
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { validAppointmentTime } from "./appointment-policy";

export type Reservation = {
  id: string;
  time: number;
  mode: "video" | "phone";
  state: "pending" | "approved" | "confirmed" | "rejected";
  created: number;
  calendarEventId?: string | null;
  meetUrl?: string | null;
  confirmationPending?: boolean | number;
};

export type TestMailKind = "request" | "receipt" | "payment" | "rejected" | "confirmation" | "reminder" | "reminder_preview";
export type TestMail = {
  id: string; reservationId: string; kind: TestMailKind; due: number; created: number;
  sent: number; leaseUntil: number; uncertain: number; token: string;
  time: number; mode: Reservation["mode"]; state: Reservation["state"]; meetUrl: string | null; displayName: string;
};

// Shared delivery rule for the manual inbox and automated worker.
export function mailCanSend(mail: TestMail, now=Date.now()) {
  if(mail.sent || mail.uncertain || mail.leaseUntil>now || mail.due>now) return false;
  if(mail.kind==="request") return mail.state==="pending" && !!mail.token && mail.time>now && mail.due>now-7*86400000;
  if(mail.kind==="receipt") return mail.state==="pending" && mail.time>now;
  if(mail.kind==="payment") return mail.state==="approved" && mail.time>now;
  if(mail.kind==="rejected") return mail.state==="rejected";
  return mail.state==="confirmed" && mail.time>now;
}
type Confirmation = {
  reservation_id: string; calendar_id: string; event_id: string;
  attempted: number; lease: string; lease_until: number; completed: number; meet_url: string;
};
type Statement = {
  all(...values: (string | number)[]): unknown[];
  get(...values: (string | number)[]): unknown;
  run(...values: (string | number)[]): { changes: number | bigint };
};
type Database = {
  exec(sql: string): void;
  prepare(sql: string): Statement;
  close(): void;
};
const requireNode = createRequire(join(process.cwd(), "package.json"));

export class ReservationConflict extends Error {}
export class ReservationInvalid extends Error {}

export function openLocalReservations(path = join(process.cwd(), ".fourbridges-local", "reservations.sqlite")) {
  if (process.env.NODE_ENV !== "development" && process.env.NODE_ENV !== "test") {
    throw new Error("Local reservation storage is disabled");
  }
  mkdirSync(dirname(path), { recursive: true });
  const { DatabaseSync } = requireNode("node:sqlite") as { DatabaseSync: new (path: string) => Database };
  const db = new DatabaseSync(path);
  try {
    db.exec(`
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS reservations (
        id TEXT PRIMARY KEY NOT NULL,
        time INTEGER NOT NULL,
        mode TEXT NOT NULL CHECK(mode IN ('video','phone')),
        state TEXT NOT NULL CHECK(state IN ('pending','approved','confirmed','rejected')),
        created INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS local_test_mail (
        id TEXT PRIMARY KEY NOT NULL, reservation_id TEXT NOT NULL,
        kind TEXT NOT NULL, due INTEGER NOT NULL, sent INTEGER NOT NULL DEFAULT 0,
        lease TEXT NOT NULL DEFAULT '', lease_until INTEGER NOT NULL DEFAULT 0,
        uncertain INTEGER NOT NULL DEFAULT 0, token TEXT NOT NULL DEFAULT '',
        token_hash TEXT NOT NULL DEFAULT '', UNIQUE(reservation_id,kind),
        FOREIGN KEY(reservation_id) REFERENCES reservations(id)
      );
      CREATE TABLE IF NOT EXISTS local_test_names (
        reservation_id TEXT PRIMARY KEY NOT NULL,
        display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 100),
        FOREIGN KEY(reservation_id) REFERENCES reservations(id)
      );
      CREATE UNIQUE INDEX IF NOT EXISTS one_active_reservation_per_slot
        ON reservations(time) WHERE state != 'rejected';
      CREATE TABLE IF NOT EXISTS google_confirmations (
        reservation_id TEXT PRIMARY KEY NOT NULL,
        calendar_id TEXT NOT NULL, event_id TEXT NOT NULL,
        attempted INTEGER NOT NULL DEFAULT 0, lease TEXT NOT NULL,
        lease_until INTEGER NOT NULL, completed INTEGER NOT NULL DEFAULT 0,
        meet_url TEXT NOT NULL DEFAULT '',
        FOREIGN KEY(reservation_id) REFERENCES reservations(id)
      );
    `);
  } catch (error) {
    db.close();
    throw error;
  }
  // These are deliberately the only fields exposed to the local UI.
  const snapshot = `SELECT r.id,r.time,r.mode,r.state,r.created,
    CASE WHEN c.completed=1 THEN c.event_id ELSE NULL END AS calendarEventId,
    CASE WHEN c.completed=1 AND c.meet_url!='' THEN c.meet_url ELSE NULL END AS meetUrl,
    CASE WHEN c.reservation_id IS NOT NULL AND c.completed=0 THEN 1 ELSE 0 END AS confirmationPending
    FROM reservations r LEFT JOIN google_confirmations c ON c.reservation_id=r.id`;
  function current(id: string) {
    return db.prepare(snapshot + " WHERE r.id=?").get(id) as Reservation | undefined;
  }
  function transaction<T>(fn: () => T): T {
    db.exec("BEGIN IMMEDIATE");
    try { const result=fn(); db.exec("COMMIT"); return result; }
    catch (error) { db.exec("ROLLBACK"); throw error; }
  }
  const mailSnapshot = `SELECT m.id,m.reservation_id AS reservationId,m.kind,m.due,m.sent,m.lease_until AS leaseUntil,
    m.uncertain,m.token,r.created,r.time,r.mode,r.state,c.meet_url AS meetUrl,
    COALESCE(n.display_name,'') AS displayName
    FROM local_test_mail m JOIN reservations r ON r.id=m.reservation_id
    LEFT JOIN google_confirmations c ON c.reservation_id=r.id
    LEFT JOIN local_test_names n ON n.reservation_id=r.id`;
  const hash = (token: string) => createHash("sha256").update(token).digest("hex");
  function queue(id: string, kind: TestMailKind, due: number, token = "") {
    db.prepare("INSERT INTO local_test_mail(id,reservation_id,kind,due,token,token_hash) VALUES(?,?,?,?,?,?) ON CONFLICT(reservation_id,kind) DO NOTHING")
      .run(randomUUID(),id,kind,due,token,token ? hash(token) : "");
  }
  function lookup(token: string, now: number) {
    if (!/^[a-f0-9]{64}$/.test(token)) return undefined;
    return db.prepare(snapshot + " JOIN local_test_mail m ON m.reservation_id=r.id WHERE m.kind='request' AND m.token_hash=? AND r.state='pending' AND r.time>? AND m.due>?")
      .get(hash(token),now,now-7*86400000) as Reservation | undefined;
  }
  function changeState(id: string, action: string, now: number, token?: string) {
    const record = current(id);
    if (!record) throw new ReservationInvalid();
    const next = action === "approve" && record.state === "pending" ? "approved"
      : action === "reject" && (record.state === "pending" || record.state === "approved") ? "rejected" : null;
    if (!next || (next !== "rejected" && record.time <= now)) throw new ReservationConflict();
    const invitation = db.prepare("SELECT id FROM local_test_mail WHERE reservation_id=? AND kind='request'").get(id);
    if (record.state === "pending" && invitation && (!token || lookup(token,now)?.id !== id)) throw new ReservationConflict();
    const result = db.prepare("UPDATE reservations SET state=? WHERE id=? AND state=? AND NOT EXISTS (SELECT 1 FROM google_confirmations WHERE reservation_id=?)").run(next,id,record.state,id);
    if (Number(result.changes)!==1) throw new ReservationConflict();
    db.prepare("UPDATE local_test_mail SET token='',token_hash='' WHERE reservation_id=? AND kind='request'").run(id);
    queue(id,next === "approved" ? "payment" : "rejected",now);
    return current(id)!;
  }
  return {
    listMail(id: string): TestMail[] {
      return db.prepare(mailSnapshot + " WHERE m.reservation_id=? ORDER BY m.due,m.rowid").all(id) as TestMail[];
    },
    prepareReminderPreview(id: string, now=Date.now()): string {
      return transaction(() => {
        const record=current(id);
        const original=db.prepare("SELECT id FROM local_test_mail WHERE reservation_id=? AND kind='reminder'").get(id);
        if(!record || record.state!=="confirmed" || record.time<=now || !original) throw new ReservationConflict();
        // A separate, unique manual sample never modifies the original reminder.
        queue(id,"reminder_preview",now);
        const sample=db.prepare("SELECT id FROM local_test_mail WHERE reservation_id=? AND kind='reminder_preview'").get(id) as {id:string};
        return sample.id;
      });
    },
    dueMail(since: number, now=Date.now()): TestMail[] {
      // Ignore earlier reservations: enabling automation does not send the old demo backlog.
      return (db.prepare(mailSnapshot + ` WHERE r.created>=? AND m.kind!='reminder_preview' AND m.due<=? AND m.sent=0 AND m.uncertain=0 AND m.lease_until<=?
        ORDER BY CASE WHEN m.kind='reminder' THEN 0 ELSE 1 END,m.due,
        CASE WHEN m.kind='receipt' THEN 0 ELSE 1 END,m.rowid`).all(since,now,now) as TestMail[])
        .filter(m=>mailCanSend(m,now));
    },
    approval(token: string, now=Date.now()) { return lookup(token,now); },
    decide(token: string, action: string, now=Date.now()) {
      return transaction(() => {
        const record=lookup(token,now);
        if (!record) throw new ReservationConflict();
        return changeState(record.id,action,now,token);
      });
    },
    claimMail(id: string, now=Date.now()) {
      return transaction(() => {
        const mail=db.prepare(mailSnapshot + " WHERE m.id=?").get(id) as TestMail | undefined;
        if (!mail || !mailCanSend(mail,now)) throw new ReservationConflict();
        const lease=randomUUID();
        // Keep an ambiguous delivery locked until reviewed rather than auto-resending.
        db.prepare("UPDATE local_test_mail SET lease=?,lease_until=?,uncertain=1 WHERE id=?").run(lease,now+120000,id);
        return { mail, lease };
      });
    },
    finishMail(id: string, lease: string, sent: boolean, now=Date.now(), retrySafe=false) {
      const result=db.prepare("UPDATE local_test_mail SET sent=?,lease_until=0,lease='',uncertain=? WHERE id=? AND lease=?").run(sent?now:0,sent||retrySafe?0:1,id,lease);
      if(Number(result.changes)!==1) throw new ReservationConflict();
    },
    list(): Reservation[] {
      return db.prepare(snapshot + " ORDER BY r.created DESC, r.id").all() as Reservation[];
    },
    beginConfirmation(id: string, calendarId: string, now = Date.now()) {
      return transaction(() => {
        const record = current(id);
        if (!record) throw new ReservationInvalid();
        const claim = db.prepare("SELECT * FROM google_confirmations WHERE reservation_id=?").get(id) as Confirmation | undefined;
        if (record.state === "confirmed" && claim?.completed === 1) return { record, claim, done: true };
        if (record.state !== "approved" || (!claim && record.time <= now) ||
            (claim && (claim.calendar_id !== calendarId || claim.lease_until > now || claim.completed))) throw new ReservationConflict();
        const lease = randomUUID();
        const until = now + 180000;
        const eventId = "fb" + id.replace(/-/g,"");
        if (claim) db.prepare("UPDATE google_confirmations SET lease=?,lease_until=? WHERE reservation_id=?").run(lease,until,id);
        else db.prepare("INSERT INTO google_confirmations(reservation_id,calendar_id,event_id,lease,lease_until) VALUES(?,?,?,?,?)").run(id,calendarId,eventId,lease,until);
        return { record, claim: { reservation_id:id, calendar_id:calendarId, event_id:eventId, attempted:claim?.attempted ?? 0, lease, lease_until:until, completed:0, meet_url:"" } as Confirmation, done:false };
      });
    },
    markAttempted(id: string, lease: string) {
      const result = db.prepare("UPDATE google_confirmations SET attempted=1 WHERE reservation_id=? AND lease=? AND completed=0").run(id,lease);
      if (Number(result.changes)!==1) throw new ReservationConflict();
    },
    releaseConfirmation(id: string, lease: string) {
      transaction(() => {
        db.prepare("DELETE FROM google_confirmations WHERE reservation_id=? AND lease=? AND attempted=0 AND completed=0").run(id,lease);
        db.prepare("UPDATE google_confirmations SET lease_until=0 WHERE reservation_id=? AND lease=? AND completed=0").run(id,lease);
      });
    },
    finishConfirmation(id: string, lease: string, meetUrl: string) {
      return transaction(() => {
        const updated = db.prepare("UPDATE google_confirmations SET completed=1,meet_url=?,lease_until=0 WHERE reservation_id=? AND lease=? AND completed=0").run(meetUrl,id,lease);
        if (Number(updated.changes)!==1) throw new ReservationConflict();
        const result = db.prepare("UPDATE reservations SET state='confirmed' WHERE id=? AND state='approved'").run(id);
        if (Number(result.changes)!==1) throw new ReservationConflict();
        const record=current(id)!;
        queue(id,"confirmation",Date.now());
        if (record.time>Date.now()) queue(id,"reminder",record.time-3600000);
        return record;
      });
    },
    reserve(time: number, mode: Reservation["mode"], now = Date.now(), displayName = ""): Reservation {
      const testName=displayName.trim().replace(/ +/g," ");
      if(testName.length>100||/[\u0000-\u001f\u007f]/.test(testName))throw new ReservationInvalid();
      if (!validAppointmentTime(time, now) || (mode !== "video" && mode !== "phone")) throw new ReservationInvalid();
      return transaction(() => {
        const id=randomUUID();
        const result=db.prepare("INSERT INTO reservations(id,time,mode,state,created) VALUES (?, ?, ?, 'pending', ?) ON CONFLICT(time) WHERE state != 'rejected' DO NOTHING").run(id,time,mode,now);
        if (Number(result.changes)!==1) throw new ReservationConflict();
        if(testName)db.prepare("INSERT INTO local_test_names(reservation_id,display_name) VALUES(?,?)").run(id,testName);
        queue(id,"request",now,randomBytes(32).toString("hex"));
        queue(id,"receipt",now);
        return { id,time,mode,state:"pending",created:now };
      });
    },
    transition(id: string, action: string, now = Date.now()): Reservation {
      return transaction(() => changeState(id,action,now));
    },
    close() { db.close(); },
  };
}

export function withLocalReservations<T>(fn: (db: ReturnType<typeof openLocalReservations>) => T): T {
  const db = openLocalReservations();
  try { return fn(db); } finally { db.close(); }
}
