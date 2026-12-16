import { z } from "zod";

export const target = z.object({
  page: z.enum(["home", "about", "photography", "welfare"]),
  field: z.enum(["title", "intro"]),
}).refine(x => x.page !== "home" || x.field === "intro", "Home supports intro only");
export const contentChange = z.object({
  page: z.enum(["home", "about", "photography", "welfare"]),
  field: z.enum(["title", "intro"]),
  value: z.string().trim().min(1).max(2000),
  expected: z.number().int().nonnegative(),
}).strict().refine(x => target.safeParse(x).success && (x.field !== "title" || x.value.length <= 120), "Unsupported field or length");
export const contentRows = z.array(z.object({
  page: z.string(), field: z.string(), value:z.string().nullable(),version:z.number().int().positive(),
}));
export type ContentRow = z.infer<typeof contentRows>[number];
export const defaults = {
  home: {intro:"Photography, fashion, visual arts and cultural recognition. A creative ecosystem with a purpose."},
  about: {title:"About IPGC",intro:"Inclusion Portfolios Glamour Consortium brings together professional photography, learning, creative publishing, festival recognition, exhibitions and community welfare."},
  photography:{title:"Photography",intro:"Professional photography across fashion, portrait, editorial, personal and commercial assignments."},
  welfare:{title:"Welfare Volunteers’ Committee",intro:"IPGC’s dedicated unit for CSR, welfare and community participation."},
} as const;

export function resolveContent(rows:ContentRow[],page:string,field:string,fallback:string) {
  return rows.find(r=>r.page===page && r.field===field)?.value ?? fallback;
}

export function enabled() {
  return process.env.IPGC_CMS_ENABLED === "true" &&
   (process.env.VERCEL_ENV !== "preview" || process.env.IPGC_CMS_ISOLATED_TEST === "true");
}

export async function rpc(name:string,body:unknown={},token?:string) {
  const base=process.env.SUPABASE_URL,key=process.env.SUPABASE_PUBLISHABLE_KEY;
  if(!base||!key) throw Error("Content backend unavailable");
  return fetch(base+"/rest/v1/rpc/"+name,{method:"POST",headers:{
    "content-type":"application/json",apikey:key,Authorization:"Bearer "+(token||key)
  },body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(10000)});
}
export async function publishedContent():Promise<ContentRow[]> {
  if(!enabled()) return [];
  try{
    const r=await rpc("ipgc_content_read");
    return r.ok ? contentRows.parse(await r.json()) : [];
  }catch{return [];}
}
