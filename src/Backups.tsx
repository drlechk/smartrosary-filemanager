import {useEffect, useState} from "react";
import {useLanguage} from "./i18n";
import type {Packet} from "./serial";

export function parseBackupReply(reply:Packet) {
  const {ids,state}=reply;
  if (reply.ok!==true || typeof state!=="string" ||
      !["pending","confirm","running","saved","cancelled","failed","idle","reboot"].includes(state) ||
      !Array.isArray(ids) || ids.length>12 ||
      !ids.every(id=>typeof id==="string" && /^\d{8}-\d{6}$/.test(id)) ||
      new Set(ids).size!==ids.length) throw Error("sd.backup");
  return {state,ids:ids as string[]};
}

export function Backups({card,wire}:{
  card:number;
  wire:{json(cmd:string,args?:Packet):Promise<Packet>};
}) {
  const {t}=useLanguage();
  const [items,setItems]=useState<string[]>([]);
  const [state,setState]=useState("loading");
  const [revision,reload]=useState(0);
  const pending=["pending","confirm","running"].includes(state);
  const locked=pending || state==="loading" || state==="reboot";
  async function send(op:"list"|"create"|"restore",id?:string,signal?:AbortSignal) {
    try {
      if(!pending)setState("loading");
      const data=parseBackupReply(await wire.json("sd.backup",{op,card:String(card),...(id?{id}:{})}));
      if(signal?.aborted)return;
      if(data.state!=="running")setItems(data.ids);
      setState(data.state);
      if(["pending","confirm","running"].includes(data.state))reload(n=>n+1);
    } catch { if(!signal?.aborted)setState("failed"); }
  }
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>void send("list",undefined,controller.signal),pending?1800:0);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[wire,card,revision]);
  return <section className="backups">
    <p>{t.sdScope}</p>
    <div className="row">
      <button className="primary" disabled={locked} onClick={()=>void send("create")}>{t.sdSave}</button>
      <button disabled={locked} onClick={()=>reload(n=>n+1)}>{t.sdRefresh}</button>
    </div>
    <p role="status">{pending?t.sdConfirm:state==="saved"?t.sdSaved:
      state==="failed"||state==="cancelled"?t.sdFailed:state==="reboot"?t.sdRestore+" …":""}</p>
    <h3>{t.sdRecent}</h3>
    {!locked && !items.length && state!=="failed" && <p>{t.sdNoBackups}</p>}
    {items.map(id=><p className="row" key={id}><span>{id}.srb</span>
      <button disabled={locked} onClick={()=>void send("restore",id)}>{t.sdRestore}</button>
    </p>)}
  </section>;
}
