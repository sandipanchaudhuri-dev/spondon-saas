import {NextRequest,NextResponse} from "next/server";
import {z} from "zod";
import {sharedLinkHeaders} from "../../../../lib/cms-access";
import {kinds} from "../../../../lib/cms-content";
export const runtime="nodejs";
const string=z.string().trim().max(5000).default("");
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null);
const media=z.object({src:z.string().max(1600).refine(s=>s.startsWith("/brand/")||s.startsWith("https://")),alt:z.string().max(300),path:z.string().max(250).optional()});
const schema=z.object({id:z.string().uuid().optional(),kind:z.enum(kinds),slug:z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(120),title:z.string().trim().min(1).max(200),description:string,issue_number:string,wardrobe:string,models:string,makeup:string,credits:string,start_date:date,end_date:date,venue:string,media:z.array(media).max(100),status:z.enum(["draft","published","archived"])});
export async function POST(req:NextRequest){
 const h=await sharedLinkHeaders(req),base=process.env.SUPABASE_URL;
 if(!h)return NextResponse.json({error:"Open the shared CMS link."},{status:401});
 if(!base)return NextResponse.json({error:"Backend unavailable"},{status:503});
 const body=await req.json().catch(()=>null);
 if(!body||!kinds.includes(body.kind))return NextResponse.json({error:"Invalid content type"},{status:400});
 const save=body.action==="save";
 if(!save&&body.action!=="list")return NextResponse.json({error:"Invalid action"},{status:400});
 let payload:unknown={p_kind:body.kind,p_admin:true};
 if(save){const parsed=schema.safeParse(body.item);if(!parsed.success||parsed.data.kind!==body.kind)return NextResponse.json({error:"Invalid content fields"},{status:400});const d=parsed.data;if(d.end_date&&d.start_date&&d.end_date<d.start_date)return NextResponse.json({error:"End date must follow start date"},{status:400});if(d.media.some(m=>!m.src.startsWith("/brand/")&&!m.src.startsWith(base+"/storage/v1/object/public/ipgc-workshop-posters/")))return NextResponse.json({error:"Use IPGC uploaded images"},{status:400});payload={p_data:d};}
 const r=await fetch(base+"/rest/v1/rpc/"+(save?"ipgc_cms_save":"ipgc_cms_list"),{method:"POST",headers:{"content-type":"application/json",...h},body:JSON.stringify(payload),cache:"no-store"});
 const result=await r.json().catch(()=>({}));
 return r.ok?NextResponse.json(result,{headers:{"cache-control":"no-store"}}):NextResponse.json({error:String(result.message||"Content request failed").slice(0,300)},{status:400});
}
