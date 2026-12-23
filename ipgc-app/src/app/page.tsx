import {GroupHome} from "./group-site";
import {publishedWorkshops,type Workshop} from "../lib/workshop-engine";

export const dynamic="force-dynamic";

export default async function Home(){
 let upcomingWorkshop:Workshop|undefined;
 try{
  const today=new Date().toISOString().slice(0,10);
  upcomingWorkshop=(await publishedWorkshops())
   .filter(w=>w.workshop_date&&(w.workshop_end_date||w.workshop_date)>=today)
   .sort((a,b)=>(a.workshop_date??"").localeCompare(b.workshop_date??""))[0];
 }catch(error){
  console.warn("Homepage upcoming workshop unavailable",error);
 }
 return <GroupHome upcomingWorkshop={upcomingWorkshop}/>;
}
