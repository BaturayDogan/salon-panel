/* global Response */
import {createHash, timingSafeEqual} from 'node:crypto';
export function bookingDispatchHandler({enabled = false, secret, run}) {
  return async request => {
    const reply = (body, status) => Response.json(body, {status, headers: {'Cache-Control':'no-store'}});
    if (!enabled || typeof secret !== 'string' || secret.length < 32) return reply({error:'disabled'},503);
    const header = request.headers.get('authorization') ?? '';
    if (header.length > 512 || !timingSafeEqual(createHash('sha256').update(header).digest(),createHash('sha256').update(`Bearer ${secret}`).digest())) return reply({error:'unauthorized'},401);
    try {return reply(await run(),200);} catch {return reply({error:'dispatch_unavailable'},503);}
  };
}
