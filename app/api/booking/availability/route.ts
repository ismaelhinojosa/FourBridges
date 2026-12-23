import {createBookingHandlers} from "../../../../lib/booking-production/http";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const handlers=createBookingHandlers();
export async function GET(){return handlers.availability();}
