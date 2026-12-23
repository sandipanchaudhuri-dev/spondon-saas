import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

// A shared URL requires no editor account. The server authenticates using a
// dedicated IPGC-scoped service identity under the existing IPGC admin policy.
type Headers={apikey:string;Authorization:string};
let cached:{token:string;expires:number}|null=null;
function validLink(req:NextRequest){
 const expected=process.env.IPGC_CMS_LINK_SECRET,provided=req.headers.get("x-ipgc-cms-link");
 if(!expected||expected.length<32||!provided||provided.length!==expected.length)return false;
 const a=Buffer.from(expected),b=Buffer.from(provided);
 return a.length===b.length&&timingSafeEqual(a,b);
}
export async function sharedLinkHeaders(req:NextRequest):Promise<Headers|null>{
 if(!validLink(req))return null;
 const base=process.env.SUPABASE_URL,key=process.env.SUPABASE_PUBLISHABLE_KEY,email=process.env.IPGC_CMS_SERVICE_EMAIL,password=process.env.IPGC_CMS_SERVICE_PASSWORD;
 if(!base||!key||!email||!password)return null;
 if(!cached||cached.expires<Date.now()+60000){
  const r=await fetch(base+"/auth/v1/token?grant_type=password",{method:"POST",headers:{"content-type":"application/json",apikey:key},body:JSON.stringify({email,password}),cache:"no-store"});
  if(!r.ok)return null;
  const d=await r.json();if(typeof d.access_token!=="string"||typeof d.expires_in!=="number")return null;
  cached={token:d.access_token,expires:Date.now()+d.expires_in*1000};
 }
 return {apikey:key,Authorization:"Bearer "+cached.token};
}
export async function adminHeaders(req:NextRequest):Promise<Headers|null>{
 const shared=await sharedLinkHeaders(req);if(shared)return shared;
 const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1],key=process.env.SUPABASE_PUBLISHABLE_KEY;
 return token&&key?{apikey:key,Authorization:"Bearer "+token}:null;
}
