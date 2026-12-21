import { useState } from "react";
import { z } from "zod";
import { useLanguage, Problem } from "./i18n";
import { Backups } from "./Backups";
import { inspect, type Inventory, type Packet } from "./serial";

interface Channel extends EventTarget {
  value:DataView;
  readValue():Promise<DataView>;
  startNotifications():Promise<unknown>;
  writeValueWithResponse(bytes:Uint8Array):Promise<void>;
}
interface Peripheral extends EventTarget {
  gatt:{
    connect():Promise<unknown>;
    disconnect():void;
    getPrimaryService(id:string):Promise<{getCharacteristic(id:string):Promise<Channel>}>;
  }
}
interface Radio {requestDevice(options:object):Promise<Peripheral>}
export const radio=()=> (navigator as Navigator & {bluetooth?:Radio}).bluetooth;
const ota="12345678-1234-5678-1234-56789abcdef0";
const fs="12345678-1234-5678-1234-56789abcf000";
const ui="b8a7a0e2-1a5d-4c1e-9d93-2c9e2b9e10";
const bytes=(d:DataView)=>new Uint8Array(d.buffer,d.byteOffset,d.byteLength);
const files=z.object({files:z.array(z.object({name:z.string().min(1).max(128),size:z.number().int().nonnegative()})).max(256)});
function response<T>(ch:Channel,request:()=>Promise<void>,decode:(b:Uint8Array)=>T|undefined,ms=8000){
  return new Promise<T>((resolve,reject)=>{
    const timer=setTimeout(()=>fail(new Problem("incomplete")),ms);
    const clear=()=>{clearTimeout(timer);ch.removeEventListener("characteristicvaluechanged",event)};
    const fail=(err:unknown)=>{clear();reject(err)};
    const event=()=>{try{const result=decode(bytes(ch.value));if(result!==undefined){clear();resolve(result)}}catch(e){fail(e)}};
    ch.addEventListener("characteristicvaluechanged",event);
    request().catch(fail);
  });
}
export class BluetoothSession{
  private ctrl!:Channel;
  private read!:Channel;
  private fsCtrl!:Channel;
  private stat!:Channel;
  internal:z.infer<typeof files>["files"]=[];
  card?:Inventory;
  private constructor(private device:Peripheral,private lost:()=>void){}
  close(){this.device.removeEventListener("gattserverdisconnected",this.lost);this.device.gatt.disconnect()}
  static async open(lost:()=>void,progress:(n:number)=>void){
    const device=await radio()!.requestDevice({filters:[{services:[ota]}],optionalServices:[fs]});
    const session=new BluetoothSession(device,lost);
    device.addEventListener("gattserverdisconnected",lost);
    try{
      await device.gatt.connect();
      const service=await device.gatt.getPrimaryService(ota);
      const status=await service.getCharacteristic(ota.slice(0,-1)+"2");
      session.ctrl=await service.getCharacteristic(ui+"ff");
      await status.startNotifications();
      const allowed=await response(status,()=>session.ctrl.writeValueWithResponse(Uint8Array.of(0x41)),
        b=>b[0]===0xa1?true:b[0]===0xa0?false:undefined,26000);
      if(!allowed)throw new Problem("btAllow");
      progress(5);
      const storage=await device.gatt.getPrimaryService(fs);
      const channel=(id:number)=>storage.getCharacteristic(fs.slice(0,-1)+id);
      session.fsCtrl=await channel(1);
      const list=await channel(2);
      session.stat=await channel(4);
      await list.startNotifications();
      await session.stat.startNotifications();
      const payload:number[]=[];
      session.internal=await response(list,()=>session.fsCtrl.writeValueWithResponse(Uint8Array.of(0x10,1,0,47)),b=>{
        if(![0xe0,0xe1,0x7b].includes(b[0]))return;
        if(payload.length+b.length>32768)throw new Problem("format");
        payload.push(...b.slice(b[0]===0x7b?0:1));
        if(b[0]!==0xe0)return files.parse(JSON.parse(new TextDecoder().decode(Uint8Array.from(payload)))).files;
      });
      progress(10);
      try{
        session.read=await service.getCharacteristic(ui+"12");
        const caps=await session.json("device.status.get");
        if(caps.sd===1) session.card=await inspect(session,progress);
      }catch{session.card=undefined;session.partial=true}
      return session;
    } catch(err){session.close();throw err}
  }
  partial=false;
  async json(cmd:string, params:Packet={}):Promise<Packet>{
    const text=new TextEncoder().encode(JSON.stringify({cmd,...params}));
    await this.ctrl.writeValueWithResponse(Uint8Array.of(0x70,...text));
    for(let i=0;i<32;i++){
      await new Promise(resolve=>setTimeout(resolve,125));
      const data=await this.read.readValue();
      let p:Packet;
      try{p=JSON.parse(new TextDecoder().decode(data))}catch{continue}
      if(p?.cmd!==cmd)continue;
      if(p.ok!==true)throw new Problem("io");
      if(params.page!==undefined && params.page!==p.page)continue;
      if(cmd==="sd.select" && p[String(params.kind)]!==params.id)continue;
      return p;
    }
    throw new Problem("incomplete");
  }
  async use(kind:"internal"|"voice"|"picture",id:string){
    if(kind==="internal"){
      const name=new TextEncoder().encode(id);
      if(!this.internal.some(f=>f.name===id)||name.length>255)throw new Problem("invalid");
      const ok=await response(this.stat,()=>this.fsCtrl.writeValueWithResponse(Uint8Array.of(0x40,name.length,...name)),b=>b[0]===0);
      if(!ok)throw new Problem("io");
      if(this.card)this.card.active.picture="";
    }else{
      const data=await this.json("sd.get");
      if(!this.card || data.card!==this.card.token || !this.card.ready)throw new Problem("changed");
      await this.json("sd.select",{kind,id,card:String(data.card)});
      this.card.active[kind]=id;
    }
  }
}

export function BluetoothFiles({session}:{session:BluetoothSession}){
  const {t}=useLanguage();
  const [busy,setBusy]=useState(false),[error,setError]=useState(false),[selected,select]=useState("");
  const card=session.card;
  async function pick(kind:"voice"|"picture"|"internal",id:string){
    if(busy)return;
    setBusy(true);setError(false);
    try{await session.use(kind,id);if(kind!=="voice")select(kind==="internal"?id:"")}catch{setError(true)}finally{setBusy(false)}
  }
  return <main className="radioFiles">
    <h1>Bluetooth</h1><p>{t.btScope}</p>
    {error&&<p role="alert">{t.io}</p>}
    <section><h2>{t.internal} ({session.internal.length})</h2>
      {session.internal.map(({name,size})=><p key={name}>{name} · {size} B <button disabled={busy} onClick={()=>pick("internal",name)}>{name===selected?t.active:t.useImage}</button></p>)}
    </section>
    {card?.backupCard!==undefined&&<details><summary>{t.sdBackups}</summary>
      <Backups key={card.backupCard} card={card.backupCard} wire={session}/></details>}
    {session.partial&&<p role="status">{t.incomplete}</p>}
    {card?.ready&&<section><h2>{t.card} · {card.firmware}</h2>
     {(["voice","picture","tone"] as const).map(kind=><details open key={kind}>
      <summary>{t[kind]} ({card.ids[kind].length})</summary>
      {kind==="voice"&&card.active.voice&&<button disabled={busy} onClick={()=>pick("voice","")}>{t.internalVoice}</button>}
      {card.ids[kind].map(id=><p key={id}>{id}.{kind==="picture"?(card.width===448?"srl":"srp"):kind==="voice"?"srv":"srt"} {card.active[kind]===id?<strong>{t.active}</strong>:kind!=="tone"&&<button disabled={busy} onClick={()=>pick(kind,id)}>{t.useNow}</button>}</p>)}
     </details>)}</section>}
  </main>
}
