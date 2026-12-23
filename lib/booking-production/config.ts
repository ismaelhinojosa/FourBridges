// Server-only configuration. No secrets use NEXT_PUBLIC_.
export class BookingConfigError extends Error {
  readonly missing: string[];
  constructor(missing: string[]) { super("Booking configuration incomplete"); this.missing=missing; }
}
type Env = Record<string,string|undefined>;
export function bookingDatabaseConfig(env:Env=process.env) {
  const url=env.BOOKING_DB_URL?.trim()??"", key=env.BOOKING_DB_SECRET?.trim()??"";
  const missing:string[]=[];
  if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url))missing.push("BOOKING_DB_URL");
  if(!/^sb_secret_[a-zA-Z0-9_-]{20,}$/.test(key))missing.push("BOOKING_DB_SECRET");
  if(missing.length)throw new BookingConfigError(missing);
  return {url,key};
}
export function productionBookingConfig(env:Env=process.env,operation:"public"|"processing"="public") {
  // A separate Preview configuration is not allowed to use the live service.
  if(env.NODE_ENV!=="production" || env.VERCEL_ENV!=="production" ||
    env.BOOKING_PROCESSING_ENABLED!=="true" || (operation==="public" && env.BOOKING_ENABLED!=="true"))
    throw new BookingConfigError(["BOOKING_ENABLED","BOOKING_PROCESSING_ENABLED"]);
  const missing:string[]=[];
  const need=(name:string,rule:RegExp)=>{const value=env[name]?.trim()??"";if(!rule.test(value))missing.push(name);return value;};
  const integer=(name:string,min:number,max:number)=>{const raw=env[name]??"";const value=Number(raw);if(!/^\d+$/.test(raw)||!Number.isSafeInteger(value)||value<min||value>max)missing.push(name);return value;};
  const email=/^[^\s@<>,;:"\\]+@[^\s@<>,;:"\\]+\.[^\s@<>,;:"\\]+$/;
  let database:{url:string;key:string}|undefined;
  try { database=bookingDatabaseConfig(env); } catch(error) {if(error instanceof BookingConfigError)missing.push(...error.missing);else throw error;}
  const origin=need("BOOKING_ORIGIN",/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}$/);
  const stage=need("BOOKING_STAGE",/^(staging|live)$/);
  const testEmail=stage==="staging"?need("BOOKING_TEST_EMAIL",email):"";
  const adminEmail=need("BOOKING_ADMIN_EMAIL",email);
  const smtpHost=need("BOOKING_SMTP_HOST",/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i);
  const smtpPort=integer("BOOKING_SMTP_PORT",465,587);if(![465,587].includes(smtpPort))missing.push("BOOKING_SMTP_PORT");
  const smtpUser=need("BOOKING_SMTP_USER",email);
  const smtpPass=need("BOOKING_SMTP_PASS",/^[^\r\n]{12,512}$/);
  const from=need("BOOKING_FROM_EMAIL",email);
  const calendarId=need("BOOKING_GOOGLE_CALENDAR_ID",email);
  if(stage==="staging"&&!calendarId.endsWith("@group.calendar.google.com"))missing.push("BOOKING_GOOGLE_CALENDAR_ID");
  const clientId=need("BOOKING_GOOGLE_CLIENT_ID",/^[A-Za-z0-9_.-]+\.apps\.googleusercontent\.com$/);
  const clientSecret=need("BOOKING_GOOGLE_CLIENT_SECRET",/^[^\s]{12,512}$/);
  const refreshToken=need("BOOKING_GOOGLE_REFRESH_TOKEN",/^[^\s]{20,2048}$/);
  const actionSecret=need("BOOKING_ACTION_SECRET",/^[a-f0-9]{64}$/);
  const rateSecret=need("BOOKING_RATE_SECRET",/^[a-f0-9]{64}$/);
  const schedulerSecret=need("CRON_SECRET",/^[a-f0-9]{64}$/);
  if(new Set([actionSecret,rateSecret,schedulerSecret]).size!==3)missing.push("BOOKING_ACTION_SECRET","BOOKING_RATE_SECRET","CRON_SECRET");
  const pendingHoldMinutes=integer("BOOKING_PENDING_HOLD_MINUTES",60,10080);
  const paymentHoldMinutes=integer("BOOKING_PAYMENT_HOLD_MINUTES",60,10080);
  const retentionDays=integer("BOOKING_RETENTION_DAYS",30,3650);
  const price=need("BOOKING_PRICE",/^(?:[1-9]\d{0,5})(?:\.\d{1,2})?$/);
  const currency=need("BOOKING_CURRENCY",/^[A-Z]{3}$/);
  const transferInstructions=need("BOOKING_TRANSFER_INSTRUCTIONS",/^[\s\S]{10,1500}$/);
  const turnstileSiteKey=need("BOOKING_TURNSTILE_SITE_KEY",/^[A-Za-z0-9_-]{10,128}$/);
  const turnstileSecret=need("BOOKING_TURNSTILE_SECRET",/^[A-Za-z0-9_-]{10,256}$/);
  if(missing.length||!database)throw new BookingConfigError([...new Set(missing)]);
  return {database,origin,stage:stage as "staging"|"live",testEmail,adminEmail,smtp:{host:smtpHost,port:smtpPort,user:smtpUser,pass:smtpPass,from},
    google:{calendarId,clientId,clientSecret,refreshToken},actionSecret,rateSecret,schedulerSecret,pendingHoldMinutes,paymentHoldMinutes,retentionDays,price,currency,transferInstructions,turnstileSiteKey,turnstileSecret};
}
