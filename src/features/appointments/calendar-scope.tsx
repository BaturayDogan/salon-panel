"use client";
import {useState} from "react";
export function CalendarScope({base,date,location,employee,service,locations,employees,services,assignments,owner}:{base:string;date:string;location:string;employee:string;service:string;locations:{id:string;name:string}[];employees:{id:string;name:string;location_id:string;active:boolean}[];services:{id:string;name:string;location_id:string;active:boolean}[];assignments:{employee_id:string;service_id:string;active:boolean}[];owner:boolean}) {
 const [loc,setLoc]=useState(location),[emp,setEmp]=useState(employee),[svc,setSvc]=useState(service);
 const people=employees.filter(x=>!loc||x.location_id===loc);
 const effectiveEmployee=people.find(x=>x.id===emp&&x.active)??people.find(x=>x.active);
 const choices=services.filter(x=>x.active&&x.location_id===loc&&assignments.some(a=>a.employee_id===effectiveEmployee?.id&&a.service_id===x.id&&a.active));
 return <form className="catalog-filters" action={base}>
  <label>Gün<input type="date" name="date" defaultValue={date} min="2000-01-01" max="2100-12-31" required/></label>
  <label>Şube<select name="location" value={loc} onChange={e=>{setLoc(e.target.value);setEmp("");setSvc("");}}><option value="">Tüm şubeler</option>{locations.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
  <label>Çalışan<select name="employee" value={emp} onChange={e=>{setEmp(e.target.value);setSvc("");}}><option value="">Tüm çalışanlar</option>{people.map(x=><option key={x.id} value={x.id}>{x.name}{x.active?"":" (pasif)"}</option>)}</select></label>
  {owner&&<label>Hizmet<select name="service" value={choices.some(x=>x.id===svc)?svc:""} onChange={e=>setSvc(e.target.value)}><option value="">Hizmet seçin</option>{choices.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
  <button className="button secondary">Göster</button>
 </form>;
}
