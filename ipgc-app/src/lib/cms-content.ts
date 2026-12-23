export const kinds=["magazine","gallery","exhibition"] as const;
export type Kind=typeof kinds[number];
export type Media={src:string;alt:string;path?:string};
export type Content={id?:string;kind:Kind;slug:string;title:string;description:string;issue_number:string;wardrobe:string;models:string;makeup:string;credits:string;start_date:string|null;end_date:string|null;venue:string;media:Media[];status:"draft"|"published"|"archived"};
export async function publicContent(kind:Kind):Promise<Content[]|null>{
 const base=process.env.SUPABASE_URL,key=process.env.SUPABASE_PUBLISHABLE_KEY;
 if(!base||!key)return null;
 try{const r=await fetch(base+"/rest/v1/rpc/ipgc_cms_list",{method:"POST",headers:{"content-type":"application/json",apikey:key,Authorization:"Bearer "+key},body:JSON.stringify({p_kind:kind}),cache:"no-store"});return r.ok?await r.json() as Content[]:null;}catch{return null;}
}
export function contentHref(c:Content){return (c.kind==="gallery"?"/photography":c.kind==="magazine"?"/magazine":"/exhibition")+"/"+c.slug;}
