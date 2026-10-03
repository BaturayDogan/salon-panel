export const DAY_NAMES = ['Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi','Pazar'];
export function validWeek(week) {
 return Array.isArray(week) && week.length===7 && week.every((d,i)=>{
  if (!d || d.day!==i+1 || Object.keys(d).length!==2 || !Array.isArray(d.slots) || d.slots.length>4) return false;
  let end=-1;
  return d.slots.every(s=>{
   if(!Array.isArray(s)||s.length!==2||!s.every(Number.isInteger)||s[0]<0||s[1]>1439||s[0]>=s[1]||s[0]<end)return false;
   end=s[1];return true;
  });
 });
}
export function validDateRange(from,through) {
 const valid = s => typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s+'T00:00:00Z')) && new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
 return valid(from)&&valid(through)&&from>='2000-01-01'&&through<='2100-12-31'&&through>=from&&(Date.parse(through)-Date.parse(from))/86400000<=365;
}
export function timeText(minutes) {return `${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;}
export function timeMinutes(value) {if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return -1;return Number(value.slice(0,2))*60+Number(value.slice(3));}
