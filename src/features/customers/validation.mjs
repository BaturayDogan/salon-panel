// Local Turkish numbers and explicit international numbers are stored as E.164.
// This checks structure only; it does not verify ownership or deliverability.
export function normalizePhone(value) {
 if(typeof value !== 'string' || value.length>40 || !/^[+0-9 ()-]+$/.test(value)) return null;
 let phone=value.replace(/[ ()-]/g,'');
 if(phone.startsWith('00')) phone='+'+phone.slice(2);
 if(/^0[1-9][0-9]{9}$/.test(phone)) phone='+90'+phone.slice(1);
 else if(/^[1-9][0-9]{9}$/.test(phone)) phone='+90'+phone;
 else if(/^90[1-9][0-9]{9}$/.test(phone)) phone='+'+phone;
 return /^\+[1-9][0-9]{7,14}$/.test(phone) ? phone : null;
}
