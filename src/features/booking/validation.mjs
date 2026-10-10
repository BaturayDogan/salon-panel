import {validUUID, validName} from '../../lib/validation.mjs';
import {normalizePhone} from '../customers/validation.mjs';
import {parseAppointmentTime, appointmentDate, shiftDate} from '../appointments/validation.mjs';

export function parseBookingRequest(input, now = Date.now()) {
  const time = parseAppointmentTime(input.date, input.time), phone = normalizePhone(input.phone);
  const today = appointmentDate(now);
  if (![input.id, input.page, input.employee, input.service].every(validUUID) || !validName(input.name) || !phone || !time
    || time.minute % 15 !== 0 || time.date < today || time.date > shiftDate(today, 30)
    || !/^\d{1,8}$/.test(input.price) || Number(input.price) > 10000000
    || !/^\d{1,3}$/.test(input.duration) || Number(input.duration) < 5 || Number(input.duration) > 480
    || input.consent !== 'yes' || input.website) return null;
  return {id: input.id, page: input.page, employee: input.employee, service: input.service, name: input.name.trim(),
    phone, date: time.date, minute: time.minute, price: Number(input.price), duration: Number(input.duration)};
}
