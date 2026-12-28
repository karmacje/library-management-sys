"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useCoverCamera } from "./use-cover-camera";
import { Dialog } from "./ui/dialog";
import { Button } from "./ui/button";

type Cover = { id: string; name: string; blob: Blob; url: string };
type Result = { id: string; status: string; title: string; author: string; publisher: string; confidence: number; fieldConfidence: {title:number;author:number;publisher:number}; error?: string };
export function ConnectedExtraction() {
  const [covers,setCovers]=useState<Cover[]>([]), [results,setResults]=useState<Result[]>([]);
  const [busy,setBusy]=useState(false),[preparing,setPreparing]=useState(false),[message,setMessage]=useState("");
  const [usage,setUsage]=useState("");
  const live=useRef(true), owned=useRef<Cover[]>([]), request=useRef<AbortController|null>(null), lock=useRef(false), retryAt=useRef(0);
  useEffect(()=>{live.current=true;return()=>{live.current=false;request.current?.abort();owned.current.forEach(c=>URL.revokeObjectURL(c.url));owned.current=[];};},[]);
  useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(owned.current.length){e.preventDefault();}};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[]);
  async function addFiles(files:File[],_replaceId?:string,isCurrent:()=>boolean=()=>true){
    if(lock.current)return;lock.current=true;setPreparing(true);
    try{for(const file of files){
      if(!live.current||!isCurrent())break;
      if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>20*1024*1024){setMessage("Use JPG, PNG or WebP covers up to 20 MB each.");continue;}
      if(owned.current.length>=24){setMessage("Stage up to 24 covers at a time.");break;}
      let bitmap:ImageBitmap|undefined;
      try{bitmap=await createImageBitmap(file);const scale=Math.min(1,1280/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext("2d");if(!ctx)throw Error();ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error()),"image/jpeg",.82));if(!live.current||!isCurrent())break;if(blob.size>1024*1024){setMessage("Prepared cover exceeds 1 MB. Try another image.");continue;}const cover={id:crypto.randomUUID(),name:file.name,blob,url:URL.createObjectURL(blob)};owned.current=[...owned.current,cover];setCovers([...owned.current]);}catch{if(live.current)setMessage("Could not prepare a cover. Try another image.");}finally{bitmap?.close();}
    }}finally{lock.current=false;if(live.current)setPreparing(false);}
  }
  const {camera,cameraReady,cameraError,capturing,video,startCamera,closeCamera,capture}=useCoverCamera(addFiles,covers.length+1);
  function remove(id:string){if(busy)return;const c=owned.current.find(c=>c.id===id);if(c)URL.revokeObjectURL(c.url);owned.current=owned.current.filter(c=>c.id!==id);setCovers([...owned.current]);setResults(r=>r.filter(x=>x.id!==id));}
  async function extract(){
    if(lock.current)return;if(Date.now()<retryAt.current){setMessage(`Wait ${Math.ceil((retryAt.current-Date.now())/1000)} seconds before retrying this chunk.`);return;}
    const batch=[...owned.current];if(!batch.length)return;
    lock.current=true;setBusy(true);setResults([]);setMessage("Extracting cover text… Results are not Catalog saves.");
    const controller=new AbortController();request.current=controller;
    try{for(let start=0;start<batch.length;start+=6){
      const items=await Promise.all(batch.slice(start,start+6).map(async c=>({id:c.id,mimeType:"image/jpeg",data:await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(Error());reader.readAsDataURL(c.blob);})})));
      const response=await fetch("/api/extract",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({items}),signal:controller.signal});const body=await response.json();if(!live.current)return;
      if(!response.ok){const delay=Number(response.headers.get("Retry-After")||body.retryAfterSeconds||0);retryAt.current=Date.now()+Math.max(0,delay)*1000;throw Error((body.error||"Extraction unavailable. Retry later.")+(delay>0?` Retry after ${delay} seconds.`:""));}
      setResults(r=>[...r,...body.items]);setUsage(JSON.stringify(body.usage||{}));
    }if(live.current)setMessage("Extraction complete. Review Needs Attention results. Nothing has been saved to the Catalog.");
    }catch(error){if(live.current)setMessage(error instanceof Error?error.message:"Extraction unavailable. Retry later.");}finally{lock.current=false;if(live.current)setBusy(false);}
  }
  return <section aria-label="Connected cover extraction" className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
    <h2 className="font-semibold">Connected cover extraction</h2><p>Stage covers locally, then explicitly start Gemini extraction. Up to six covers per request. Extracted text is not a Catalog save.</p>
    <p>Images stay in memory. Reloading or signing out loses pending covers and results; recapture will be necessary.</p>
    <label>Upload covers<input aria-label="Upload covers" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy||preparing} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value="";void addFiles(files);}}/></label>
    <Button disabled={busy||preparing} onClick={()=>void startCamera()}>Open cover camera</Button>
    <ul>{covers.map(c=><li key={c.id}><Image src={c.url} alt={`Prepared cover ${c.name}`} width={96} height={128} unoptimized style={{objectFit:"contain"}} />{c.name} <Button disabled={busy} onClick={()=>remove(c.id)}>Remove {c.name}</Button></li>)}</ul>
    <Button disabled={!covers.length||busy||preparing} onClick={()=>void extract()}>{busy?"Extracting…":"Start extraction / Retry"}</Button>
    {preparing&&<p role="status">Preparing covers locally…</p>}{message&&<p role="status">{message}</p>}{usage&&<p>Last request token usage: {usage}</p>}
    <ul aria-label="Extraction results">{results.map(r=><li key={r.id}><strong>{r.title||"Unresolved cover"}</strong> · {r.status} · {Math.round(r.confidence*100)}%<p>Title confidence: {Math.round(r.fieldConfidence.title*100)}% · Author: {r.author||"Not found"} ({r.author?`${Math.round(r.fieldConfidence.author*100)}%`:"unavailable"}) · Publisher: {r.publisher||"Not found"} ({r.publisher?`${Math.round(r.fieldConfidence.publisher*100)}%`:"unavailable"})</p>{r.error&&<p>{r.error}</p>}</li>)}</ul>
    <Dialog open={camera} onOpenChange={open=>{if(!open)closeCamera();}} title="Capture a cover" description="Camera images are prepared locally; Gemini runs only after Start extraction.">
      <video ref={video} autoPlay muted playsInline aria-label="Live cover camera" />{cameraError&&<p role="alert">{cameraError}</p>}<Button disabled={!cameraReady||capturing} onClick={()=>void capture()}>Capture cover</Button>
    </Dialog>
  </section>;
}


