import type {Metadata} from "next";
import {GroupSection} from "../group-site";
import {ContentListing} from "../cms-public";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Photography | IPGC"};
export default function Page(){return <GroupSection section="photography"><ContentListing kind="gallery"/></GroupSection>}
