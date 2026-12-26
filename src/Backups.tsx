import {useEffect, useState} from "react";
import {useLanguage} from "./i18n";
import type {Packet} from "./serial";

export function parseBackupReply(reply:Packet) {
  const {ids,state,progress,total}=reply;
  if (reply.ok!==true || typeof state!=="string" ||
      !["pending","confirm","running","saved","cancelled","failed","idle","reboot"].includes(state) ||
      !Array.isArray(ids) || ids.length>12 ||
      !ids.every(id=>typeof id==="string" && /^\d{8}-\d{6}$/.test(id)) ||
      (progress!==undefined && (typeof progress!=="number" || !Number.isInteger(progress) || progress<0 || progress>100)) ||
      (total!==undefined && (typeof total!=="number" || !Number.isSafeInteger(total) || Math.min(total,12)!==ids.length)) ||
      new Set(ids).size!==ids.length) throw Error("sd.backup");
  return {state,progress,total,ids:ids as string[]};
}

// Older firmware returns only the twelve most recent names.
export function backupBadge(data:ReturnType<typeof parseBackupReply>) {
  if(data.state==="running")return "…";
  if(data.state==="failed")return "—";
  return String(data.total ?? (data.ids.length===12 ? "12+" : data.ids.length));
}

export function Backups({card,wire,onCount}:{
  card:number;
  onCount?:(value:string)=>void;
  wire:{json(cmd:string,args?:Packet):Promise<Packet>};
}) {
  const {t}=useLanguage();
  const [items,setItems]=useState<string[]>([]);
  const [state,setState]=useState("loading");
  const [percent,setPercent]=useState<number>();
  const [count,setCount]=useState<number>();
  const [revision,reload]=useState(0);
  const pending=["pending","confirm","running"].includes(state);
  const locked=pending || state==="loading" || state==="reboot";
  async function send(op:"list"|"create"|"restore",id?:string,signal?:AbortSignal) {
    try {
      if(!pending)setState("loading");
      const data=parseBackupReply(await wire.json("sd.backup",{op,card:String(card),...(id?{id}:{})}));
      if(signal?.aborted)return;
      setPercent(data.progress);
      if(data.state!=="running"){
        setItems(data.ids);
        setCount(data.total);
        onCount?.(backupBadge(data));
      }
      setState(data.state);
      if(["pending","confirm","running"].includes(data.state))reload(n=>n+1);
    } catch {
      if(!signal?.aborted){
        setState("failed");
        onCount?.("—");
      }
    }
  }
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>void send("list",undefined,controller.signal),pending?600:0);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[wire,card,revision,onCount]);
  return <section className="backups">
    <p>{t.sdScope}</p>
    <div className="row">
      <button className="primary" disabled={locked} onClick={()=>void send("create")}>{t.sdSave}</button>
      <button disabled={locked} onClick={()=>reload(n=>n+1)}>{t.sdRefresh}</button>
    </div>
    {state==="running" && <progress aria-label={t.sdBackups} max={100} value={percent}/>}
    <p role="status">{state==="running"?t.sdBackups+(percent===undefined?" …":" · "+percent+" %"):pending?t.sdConfirm:state==="saved"?t.sdSaved:
      state==="failed"||state==="cancelled"?t.sdFailed:state==="reboot"?t.sdRestore+" …":""}</p>
    <h3>{count===undefined?t.sdRecent:t.sdBackups+" ("+count+")"}</h3>
    {count!==undefined && count>items.length && <p>{t.sdRecent}</p>}
    {!locked && !items.length && state!=="failed" && <p>{t.sdNoBackups}</p>}
    {items.map(id=><p className="row" key={id}><span>{id}.srb</span>
      <button disabled={locked} onClick={()=>void send("restore",id)}>{t.sdRestore}</button>
    </p>)}
  </section>;
}
