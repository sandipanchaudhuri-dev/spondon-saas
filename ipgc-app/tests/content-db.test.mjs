import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PGlite} from "@electric-sql/pglite";

test("content isolation, audit, optimistic locking and rollback",async()=>{
 const db=new PGlite();
 try{
 await db.exec(`create role anon; create role authenticated; create schema auth; create schema ipgc;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002'),('00000000-0000-0000-0000-000000000003');`);
 await db.exec(await readFile(new URL("../db/content-editor.sql",import.meta.url),"utf8"));
 await db.exec("insert into ipgc.content_editors values ('00000000-0000-0000-0000-000000000001','editor',true),('00000000-0000-0000-0000-000000000002','owner',true)");
 const actor=async(n,role="authenticated")=>{await db.exec("reset role; set role "+role);await db.query("select set_config('request.jwt.claim.sub',$1,false)",[n?"00000000-0000-0000-0000-00000000000"+n:""]);};
 const read=async()=> (await db.query("select public.ipgc_content_read() as data")).rows[0].data;
 const write=async(page,field,value,expected,restore=null)=>(await db.query("select public.ipgc_content_write($1,$2,$3,$4,$5) as data",[page,field,value,expected,restore])).rows[0].data;
 await actor(null,"anon");
 assert.deepEqual(await read(),[]);
 await assert.rejects(write("about","intro","No",0),/permission denied/i);
 await actor(3);
 await assert.rejects(write("about","intro","No",0),/Content editor access required/);
 await actor(1);
 assert.equal((await write("about","intro","New intro",0)).version,1);
 assert.equal((await read())[0].value,"New intro");
 await assert.rejects(write("about","intro","stale",0),/Content changed/);
 await assert.rejects(write("shyama-samman","intro","No",0),/Unsupported content field/);
 await assert.rejects(write("about","intro",null,1,0),/Owner permission required/);
 await assert.rejects(db.exec("update ipgc.content_editors set role='owner'"),/permission denied/i);
 await actor(2);
 assert.equal((await write("about","intro","Second",1)).version,2);
 assert.equal((await write("about","intro",null,2,1)).value,"New intro");
 assert.equal((await write("about","intro",null,3,0)).version,4);
 assert.deepEqual(await read(),[]);
 assert.equal((await write("about","intro","After restore",4)).version,5);
 const hist=(await db.query("select public.ipgc_content_history() as data")).rows[0].data;
 assert.equal(hist.length,5);assert.equal(hist[0].actor,"00000000-0000-0000-0000-000000000002");
 await db.exec("reset role; update ipgc.content_editors set enabled=false where role='editor'");
 await actor(1);await assert.rejects(write("about","intro","revoked",5),/Content editor access required/);
 }finally{await db.close()}
});
