"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useCoverCamera } from "./use-cover-camera";
import { Dialog } from "./ui/dialog";
import { Button } from "./ui/button";

// The receipt belongs to the staged cover, so every retry of it counts once.
type Cover = { id: string; receipt: string; name: string; blob: Blob; url: string };
type Row = { id: string; name: string; status: "extracted" | "saved" | "needs attention"; title: string; author: string; publisher: string; confidence: number; fieldConfidence: {title:number;author:number;publisher:number}; error?: string };
type Extracted = Omit<Row, "name" | "status"> & { status: string };
type Saved = { id: string; status: "saved" | "attention" | "error"; error?: string; retryAfterSeconds?: number };
// Membership and the taxonomy snapshot are fixed at Start and survive a pause.
type Batch = { chunks: string[][]; taxonomy?: unknown };

const readData = (blob: Blob) => new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(Error("A staged cover could not be read."));reader.readAsDataURL(blob);});

const secondsUntil = (time: number) => Math.ceil((time - Date.now()) / 1000);
const timeAfter = (seconds: number) => Date.now() + seconds * 1000;

export function ConnectedExtraction({ onSaved }: { onSaved: () => void }) {
  const [covers,setCovers]=useState<Cover[]>([]), [rows,setRows]=useState<Row[]>([]);
  const [busy,setBusy]=useState(false),[preparing,setPreparing]=useState(false),[message,setMessage]=useState("");
  const [usage,setUsage]=useState({extraction:"",classification:""});
  const [activity,setActivity]=useState<{batch:string[];chunk:string[];stage:string}>({batch:[],chunk:[],stage:""});
  const [added,setAdded]=useState(0);
  const live=useRef(true), owned=useRef<Cover[]>([]), done=useRef(new Map<string,Row>()), batch=useRef<Batch|null>(null);
  const request=useRef<AbortController|null>(null), preparingLock=useRef(false), running=useRef(false), retryAt=useRef(0);
  useEffect(()=>{live.current=true;return()=>{live.current=false;request.current?.abort();owned.current.forEach(c=>URL.revokeObjectURL(c.url));owned.current=[];};},[]);
  useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(owned.current.length){e.preventDefault();}};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[]);
  async function addFiles(files:File[],_replaceId?:string,isCurrent:()=>boolean=()=>true){
    if(preparingLock.current)return;preparingLock.current=true;setPreparing(true);
    try{for(const file of files){
      if(!live.current||!isCurrent())break;
      if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>20*1024*1024){setMessage("Use JPG, PNG or WebP covers up to 20 MB each.");continue;}
      if(owned.current.length>=24){setMessage("Stage up to 24 covers at a time.");break;}
      let bitmap:ImageBitmap|undefined;
      try{bitmap=await createImageBitmap(file);const scale=Math.min(1,1280/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext("2d");if(!ctx)throw Error();ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error()),"image/jpeg",.82));if(!live.current||!isCurrent())break;if(blob.size>1024*1024){setMessage("Prepared cover exceeds 1 MB. Try another image.");continue;}const cover={id:crypto.randomUUID(),receipt:crypto.randomUUID(),name:file.name,blob,url:URL.createObjectURL(blob)};owned.current=[...owned.current,cover];setCovers(owned.current);setAdded(n=>n+1);}catch{if(live.current)setMessage("Could not prepare a cover. Try another image.");}finally{bitmap?.close();}
    }}finally{preparingLock.current=false;if(live.current)setPreparing(false);}
  }
  const {camera,cameraReady,cameraError,capturing,video,startCamera,closeCamera,capture}=useCoverCamera(addFiles,added+1);
  function release(id:string){const cover=owned.current.find(c=>c.id===id);if(cover)URL.revokeObjectURL(cover.url);owned.current=owned.current.filter(c=>c.id!==id);setCovers(owned.current);}
  function remove(id:string){
    if(running.current&&batch.current?.chunks.flat().includes(id))return;
    release(id);done.current.delete(id);setRows(r=>r.filter(x=>x.id!==id));
    // Discarding the last unfinished cover of a paused batch ends that batch.
    if(!running.current&&batch.current&&!batch.current.chunks.flat().some(member=>owned.current.some(c=>c.id===member)&&done.current.get(member)?.status!=="needs attention")){batch.current=null;setActivity({batch:[],chunk:[],stage:""});}
  }
  function record(row:Row){done.current.set(row.id,row);setRows(r=>r.some(x=>x.id===row.id)?r.map(x=>x.id===row.id?row:x):[...r,row]);}
  async function call(url:string,init:RequestInit,offline:string){
    let response:Response,body;
    try{response=await fetch(url,{...init,signal:request.current?.signal});body=await response.json();}catch{throw Error(offline);}
    if(!response.ok){wait(Number(response.headers.get("Retry-After")||body.retryAfterSeconds||0));throw Error(body.error||offline);}
    return body;
  }
  function wait(seconds:number){if(seconds>0)retryAt.current=Math.max(retryAt.current,timeAfter(seconds));}
  const post=(body:unknown):RequestInit=>({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  async function extractChunk(chunk:Cover[]){
    const items=await Promise.all(chunk.map(async c=>({id:c.id,mimeType:"image/jpeg",data:await readData(c.blob)})));
    const body=await call("/api/extract",post({items}),"Could not reach cover extraction.");
    if(!live.current)return;
    setUsage(u=>({...u,extraction:JSON.stringify(body.usage||{})}));
    for(const cover of chunk){
      const item=(body.items as Extracted[]).find(x=>x.id===cover.id);
      if(!item)throw Error("Extraction returned an incomplete chunk.");
      const savable=item.status==="ready"&&!!item.title.trim()&&[item.title,item.author,item.publisher].every(v=>v.length<=1000);
      record({...item,name:cover.name,status:savable?"extracted":"needs attention"});
    }
  }
  async function saveChunk(chunk:Cover[],taxonomy:unknown){
    const items=chunk.map(c=>{const {title,author,publisher}=done.current.get(c.id)!;return{id:c.id,receipt:c.receipt,title,author,publisher};});
    const body=await call("/api/process",post({items,taxonomy}),"Could not reach the Catalog.");
    if(!live.current)return;
    setUsage(u=>({...u,classification:JSON.stringify(body.usage||{})}));
    let failure="",saved=false;
    for(const cover of chunk){
      const result=(body.items as Saved[]).find(x=>x?.id===cover.id);
      const row=done.current.get(cover.id)!;
      if(result?.status==="saved"){saved=true;record({...row,status:"saved",error:undefined});release(cover.id);}
      else if(result?.status==="attention")record({...row,status:"needs attention",error:result.error});
      else{failure=result?.error||"The Catalog save failed.";wait(result?.retryAfterSeconds||0);record({...row,error:failure});}
    }
    if(saved)onSaved();
    if(failure)throw Error(failure);
  }
  async function start(){
    if(running.current||preparingLock.current)return;
    const delay=secondsUntil(retryAt.current);
    if(delay>0){setMessage(`Wait ${delay} seconds before retrying.`);return;}
    if(!batch.current){
      const ids=owned.current.map(c=>c.id).filter(id=>done.current.get(id)?.status!=="needs attention");
      if(!ids.length){setMessage("No covers are queued. Remove and recapture any cover that needs attention.");return;}
      batch.current={chunks:Array.from({length:Math.ceil(ids.length/6)},(_,n)=>ids.slice(n*6,n*6+6))};
    }
    const current=batch.current,members=current.chunks.flat();
    running.current=true;setBusy(true);setActivity({batch:members,chunk:[],stage:""});setMessage("Processing the batch. Covers added now wait for the next start.");
    request.current=new AbortController();
    try{
      current.taxonomy??=(await call("/api/process",{cache:"no-store"},"Could not reach the Catalog.")).taxonomy;
      for(const ids of current.chunks){
        const pending=()=>owned.current.filter(c=>ids.includes(c.id)&&done.current.get(c.id)?.status!=="needs attention");
        const unread=pending().filter(c=>!done.current.has(c.id));
        if(unread.length){setActivity({batch:members,chunk:ids,stage:"extracting"});await extractChunk(unread);}
        if(!live.current)return;
        const extracted=pending();
        if(extracted.length){setActivity({batch:members,chunk:ids,stage:"categorizing"});await saveChunk(extracted,current.taxonomy);}
        if(!live.current)return;
      }
      batch.current=null;
      const results=members.map(id=>done.current.get(id)).filter(row=>!!row);
      const attention=results.filter(row=>row.status==="needs attention").length;
      setActivity({batch:[],chunk:[],stage:""});
      setMessage(`Extraction complete. Catalog saves complete. ${results.length-attention} saved, ${attention} need attention.`);
    }catch(error){
      if(live.current){setActivity({batch:members,chunk:[],stage:"paused"});setMessage(`Catalog save paused. ${error instanceof Error?error.message:"Processing is unavailable."} Retry resumes this batch without repeating finished items.`);}
    }finally{running.current=false;if(live.current)setBusy(false);}
  }
  function coverStatus(id:string){
    const row=rows.find(x=>x.id===id);
    if(row?.status==="needs attention")return "needs attention";
    if(!activity.batch.includes(id))return activity.batch.length?"queued for next start":"queued";
    if(activity.stage==="paused")return "paused";
    return activity.chunk.includes(id)?activity.stage:"queued";
  }
  return <section aria-label="Connected cover extraction" className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
    <h2 className="font-semibold">Connected cover extraction</h2><p>Stage covers, then explicitly start. Each chunk of up to six covers is read, categorized, and saved to the shared Catalog before the next one.</p>
    <p>Images stay in memory until saved. Reloading or signing out loses pending covers and results; recapture will be necessary.</p>
    <label>Upload covers<input aria-label="Upload covers" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={preparing} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value="";void addFiles(files);}}/></label>
    <Button onClick={()=>void startCamera()}>Open cover camera</Button>
    <ul aria-label="Staged covers">{covers.map(c=><li key={c.id}><Image src={c.url} alt={`Prepared cover ${c.name}`} width={96} height={128} unoptimized style={{objectFit:"contain"}} />{c.name} <span>{coverStatus(c.id)}</span> <Button disabled={busy&&activity.batch.includes(c.id)} onClick={()=>remove(c.id)}>Remove {c.name}</Button></li>)}</ul>
    <Button disabled={!covers.length||busy||preparing} onClick={()=>void start()}>{busy?"Processing…":"Start extraction / Retry"}</Button>
    {preparing&&<p role="status">Preparing covers locally…</p>}{message&&<p role="status">{message}</p>}
    {usage.extraction&&<p>Last extraction token usage: {usage.extraction}</p>}{usage.classification&&<p>Last classification token usage: {usage.classification}</p>}
    <ul aria-label="Extraction results">{rows.map(r=><li key={r.id}><strong>{r.title||"Unresolved cover"}</strong> · <span>{r.status}</span> · {Math.round(r.confidence*100)}% · {r.name}<p>Title confidence: {Math.round(r.fieldConfidence.title*100)}% · Author: {r.author||"Not found"} ({r.author?`${Math.round(r.fieldConfidence.author*100)}%`:"unavailable"}) · Publisher: {r.publisher||"Not found"} ({r.publisher?`${Math.round(r.fieldConfidence.publisher*100)}%`:"unavailable"})</p>{r.error&&<p>{r.error}</p>}</li>)}</ul>
    <Dialog open={camera} onOpenChange={open=>{if(!open)closeCamera();}} title="Capture a cover" description="Camera images are prepared locally; Gemini runs only after Start extraction.">
      <video ref={video} autoPlay muted playsInline aria-label="Live cover camera" />{cameraError&&<p role="alert">{cameraError}</p>}<Button disabled={!cameraReady||capturing} onClick={()=>void capture()}>Capture cover</Button>
    </Dialog>
  </section>;
}
