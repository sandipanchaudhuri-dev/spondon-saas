import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {publicContent} from "../../../lib/cms-content";
import {ContentDetail} from "../../cms-public";
export const dynamic="force-dynamic";
type Props={params:Promise<{slug:string}>};
async function get({params}:Props){const {slug}=await params;return (await publicContent("exhibition")||[]).find(c=>c.slug===slug);}
export async function generateMetadata(p:Props):Promise<Metadata>{const c=await get(p);return c?{title:c.title+" | IPGC",description:c.description,openGraph:{title:c.title,description:c.description,images:[new URL(c.media[0].src,"https://www.ipgc.in").href]}}:{};}
export default async function Page(p:Props){const c=await get(p);if(!c)notFound();return <ContentDetail item={c}/>;}
