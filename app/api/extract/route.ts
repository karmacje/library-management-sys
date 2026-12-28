import { AccessError, checkOrigin, createRouteClient, errorResponse, requireMember } from "@/lib/supabase/route-client";
import { extractCovers, ExtractionError, MAX_EXTRACTION_BYTES } from "@/lib/gemini-extraction";
export async function POST(request: Request) {
  try {
    const {client,config,reply}=await createRouteClient();
    checkOrigin(request,config.origin);
    await requireMember(client,config.libraryId);
    if(!request.headers.get("content-type")?.startsWith("application/json"))throw new AccessError(400,"invalid-input","Send JSON cover data.");
    const reader=request.body?.getReader();
    if(!reader)throw new AccessError(400,"invalid-input","Send cover data.");
    const chunks:Uint8Array[]=[];let size=0;
    const deadline=Date.now()+15000;
    while(true){const remaining=deadline-Date.now();if(remaining<=0)throw new AccessError(408,"body-timeout","Cover upload timed out.");let timer:ReturnType<typeof setTimeout>|undefined;const {done,value}=await Promise.race([reader.read(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>{void reader.cancel().catch(()=>{});reject(new AccessError(408,"body-timeout","Cover upload timed out."));},remaining);})]).finally(()=>{if(timer)clearTimeout(timer);});if(done)break;size+=value.byteLength;if(size>MAX_EXTRACTION_BYTES+16384){await reader.cancel();throw new AccessError(413,"too-large","Prepared cover chunk is too large.");}chunks.push(value);}
    let input;try{input=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{throw new AccessError(400,"invalid-input","Send valid cover JSON.");}
    return reply(await extractCovers(input?.items,{apiKey:process.env.GEMINI_API_KEY??"",model:process.env.GEMINI_MODEL??""}));
  }catch(error){
    if(error instanceof ExtractionError){const response=Response.json({code:error.code,error:error.message,retryAfterSeconds:error.retryAfterSeconds},{status:error.status,headers:{"Cache-Control":"no-store"}});if(error.retryAfterSeconds)response.headers.set("Retry-After",String(error.retryAfterSeconds));return response;}
    return errorResponse(error);
  }
}
