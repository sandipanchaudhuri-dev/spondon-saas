import type {Metadata} from "next";
import {GroupSection} from "../group-site";
import {ContentListing} from "../cms-public";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"IPGC প্রদর্শনী | ১২ মাসে ১৩ পার্বণ — Photography Contest 2027",description:"Free online festival photography contest: mobile and camera categories, ₹5,000 in cash prizes, rules and jury."};
export default function Page(){return <GroupSection section="exhibition"><ContentListing kind="exhibition"/></GroupSection>}
