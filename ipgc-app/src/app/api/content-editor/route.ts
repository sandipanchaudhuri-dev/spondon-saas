import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { enabled, rpc, contentChange, target } from "../../../lib/content-editor";
export const runtime="nodejs";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"cache-control":"no-store"}});
export async function POST(req:NextRequest){
  if(!enabled()) return reply({error:"Content editing is not enabled in this environment."},503);
  const raw=await req.text();
  if(raw.length>16000)return reply({error:"Request too large"},413);
  let body:Record<string,unknown>;
  try{body=z.record(z.unknown()).parse(JSON.parse(raw));}catch{return reply({error:"Invalid request"},400);}
  const base=process.env.SUPABASE_URL,key=process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!base||!key)return reply({error:"Backend unavailable"},503);
  try{
    if(body.action==="request"||body.action==="verify"){
      const e=z.string().email().max(254).safeParse(body.email);
      const allowed=(process.env.IPGC_CONTENT_ALLOWED_EMAILS||"").split(",").map(s=>s.trim().toLowerCase());
      if(!e.success||!allowed.includes(e.data.toLowerCase()))return reply({error:"Content editor access required"},403);
      const email=e.data.toLowerCase();
      const verify=body.action==="verify";
      if(verify&&!z.string().regex(/^\d{6,8}$/).safeParse(body.code).success)return reply({error:"Enter the email code"},400);
      const auth=await fetch(base+"/auth/v1/"+(verify?"verify":"otp"),{method:"POST",headers:{"content-type":"application/json",apikey:key},body:JSON.stringify(verify?{email,token:body.code,type:"email"}:{email,create_user:false}),cache:"no-store",signal:AbortSignal.timeout(10000)});
      if(!auth.ok)return reply({error:"Email authentication failed"},401);
      if(!verify)return reply({sent:true});
      const {access_token}=await auth.json();
      if(typeof access_token!=="string")return reply({error:"Invalid session"},401);
      const session=await rpc("ipgc_content_session",{},access_token);
      if(!session.ok)return reply({error:"Content editor permission required"},403);
      return reply({token:access_token,role:await session.json()});
    }
    const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if(!token)return reply({error:"Sign in first"},401);
    const session=await rpc("ipgc_content_session",{},token);
    if(!session.ok)return reply({error:"Content editor permission required"},403);
    const role=await session.json();
    if(role!=="owner"&&role!=="editor")return reply({error:"Content editor permission required"},403);
    if(body.action==="list"){
      const [current,history]=await Promise.all([rpc("ipgc_content_read",{},token),rpc("ipgc_content_history",{},token)]);
      if(!current.ok||!history.ok)return reply({error:"Content unavailable"},502);
      return reply({current:await current.json(),history:await history.json(),role});
    }
    if(body.action==="prepare"){
      const parsed=z.object({page:z.string(),field:z.string(),instruction:z.string().trim().min(1).max(4000),current:z.string().max(2000)}).safeParse(body);
      if(!parsed.success||!target.safeParse(parsed.data).success)return reply({error:"Choose a supported content field"},400);
      const ai=process.env.OPENAI_API_KEY;
      if(!ai)return reply({error:"AI is not configured. Enter the replacement text manually."},503);
      const r=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{"content-type":"application/json",Authorization:"Bearer "+ai},body:JSON.stringify({
        model:process.env.IPGC_AI_MODEL||"gpt-4.1-mini",store:false,max_output_tokens:1000,
        instructions:"Draft replacement plain text for the specified IPGC website field only. Follow the user's requested content change; do not invent facts, do not produce HTML or code. Return only the replacement text. If insufficient information, return an empty value.",
        input:JSON.stringify(parsed.data),text:{format:{type:"json_schema",name:"ipgc_content",strict:true,schema:{type:"object",properties:{value:{type:"string"}},required:["value"],additionalProperties:false}}}
      }),signal:AbortSignal.timeout(45000)});
      if(!r.ok)return reply({error:"AI preparation unavailable"},502);
      const data=await r.json();
      const output=data.output?.flatMap((v:{content?:{type:string;text?:string}[]})=>v.content||[]).find((c:{type:string})=>c.type==="output_text")?.text;
      let draft;try{draft=JSON.parse(output);}catch{return reply({error:"No valid AI draft returned"},502);}
      const check=contentChange.safeParse({page:parsed.data.page,field:parsed.data.field,value:draft.value,expected:0});
      if(!check.success)return reply({error:"AI draft needs more information or exceeds the field limit"},422);
      return reply({value:check.data.value});
    }
    if(body.action==="publish"||body.action==="rollback"){
      if(body.confirm!==true)return reply({error:"Review and confirm before publishing"},400);
      let args;
      if(body.action==="rollback"){
        if(role!=="owner")return reply({error:"Owner permission required"},403);
        const p=z.object({page:z.string(),field:z.string(),expected:z.number().int().nonnegative(),restore:z.number().int().nonnegative()}).safeParse(body);
        if(!p.success||!target.safeParse(p.data).success)return reply({error:"Invalid rollback"},400);
        args={p_page:p.data.page,p_field:p.data.field,p_expected:p.data.expected,p_restore:p.data.restore,p_value:null};
      }else{
        const p=contentChange.safeParse(body.change);
        if(!p.success)return reply({error:"Invalid content change"},400);
        args={p_page:p.data.page,p_field:p.data.field,p_expected:p.data.expected,p_value:p.data.value,p_restore:null};
      }
      const r=await rpc("ipgc_content_write",args,token);
      if(!r.ok){const d=await r.json().catch(()=>({}));return reply({error:d.code==="40001"?"Content changed; reload and review.":"Content update rejected."},d.code==="40001"?409:r.status===403?403:400);}
      return reply(await r.json());
    }
    return reply({error:"Unsupported action"},400);
  }catch{return reply({error:"Content service unavailable"},503);}
}
