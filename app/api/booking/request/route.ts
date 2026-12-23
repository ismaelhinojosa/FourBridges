import {createBookingHandlers} from "../../../../lib/booking-production/http";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const handlers=createBookingHandlers();
export async function POST(request:Request){return handlers.request(request);}
