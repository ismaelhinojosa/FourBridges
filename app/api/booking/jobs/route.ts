import {createBookingHandlers} from "../../../../lib/booking-production/http";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const handlers=createBookingHandlers();
export const maxDuration=60;
export async function GET(request:Request){return handlers.job(request);}
export async function POST(request:Request){return handlers.job(request);}
