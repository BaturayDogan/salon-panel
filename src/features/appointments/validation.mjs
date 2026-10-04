import {validDateRange,timeMinutes} from '../hours/validation.mjs';
export function parseAppointmentTime(date,time) {
 const minute=timeMinutes(time);
 return validDateRange(date,date)&&minute>=0?{date,minute}:null;
}
export function appointmentClock(timestamp) {
 return new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(timestamp));
}
export function appointmentDate(timestamp) {
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(timestamp));
 const get=k=>parts.find(x=>x.type===k)?.value;
 return `${get('year')}-${get('month')}-${get('day')}`;
}
export function shiftDate(date,days) {
 return new Date(Date.parse(date+'T12:00:00Z')+days*86400000).toISOString().slice(0,10);
}
