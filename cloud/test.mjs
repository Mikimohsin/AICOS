import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import worker from './dist/server/index.js'
const sqlite=new DatabaseSync(':memory:')
sqlite.exec(fs.readFileSync('drizzle/0001_tasks.sql','utf8'))
const DB={prepare(sql){
 const statement=sqlite.prepare(sql)
 return {bind(...args){return {
  run:()=>({meta:statement.run(...args)}),
  all:()=>({results:statement.all(...args)})
 }}}
}}
const origin='https://example.org'
const request=(user,body,site=origin)=>worker.fetch(new Request(origin+'/tasks',{
 method:body?'POST':'GET',headers:{Origin:site,'oai-authenticated-user-id':user,'Content-Type':'application/json'},
 body:JSON.stringify(body)}),{DB})
assert.equal((await request('')).status,401)
const task={action:'create',text:'Does your package include LinkedIn posts and a newsletter?',id:crypto.randomUUID()}
assert.equal((await request('owner',task,'https://other.example')).status,403)
assert.equal((await request('owner',task)).status,200)
assert.equal((await request('owner',task)).status,409)
assert.deepEqual(await (await request('other')).json(),[])
const [row]=await (await request('owner')).json()
assert.equal(row.category,'Deliverables')
assert.match(row.draft,/LinkedIn/)
const decision={id:row.id,action:'Approved',draft:'Reviewed'}
assert.equal((await request('other',decision)).status,409)
assert.equal((await request('owner',decision)).status,200)
assert.equal((await request('owner',decision)).status,409)
assert.equal((await (await request('owner')).json())[0].draft,'Reviewed')
for(const [text,expected] of [
 ['Please rewrite this introduction','Revision'],['Can we get a quote for this?','Commercial'],
 ['Which file format should we submit?','Intake'],['Is tomorrow possible?','Schedule'],
 ['Could you sign our contract?','Sensitive'],['unrelated sentence','Unclear']]){
 const id=crypto.randomUUID()
 assert.equal((await request('owner',{...task,id,text})).status,200)
 const result=(await (await request('owner')).json()).find(r=>r.id===id)
 assert.equal(result.category,expected)
 if(expected==='Sensitive')assert.equal(result.draft,'')
}
console.log('Worker classification, isolation, decisions and retry checks passed')
sqlite.exec(fs.readFileSync('drizzle/0002_missions.sql','utf8'))
const list=async user=>(await worker.fetch(new Request(origin+'/missions',{headers:{'oai-authenticated-user-id':user}}),{DB})).json()
const base={action:'delegate',topic:'founders',market:'PK',id:crypto.randomUUID()}
const original=globalThis.fetch
globalThis.fetch=async url=>{
 assert.equal(new URL(url).hostname,'itunes.apple.com')
 return Response.json({results:[{collectionId:125,collectionName:'Example',trackCount:22},{collectionId:125,collectionName:'Example'},{collectionId:-1}]})
}
assert.equal((await request('owner',{...base,market:'XX'})).status,400)
const report=await (await request('owner',base)).json()
assert.equal(report.results.length,1)
assert.equal((await list('owner')).missions.length,1)
assert.equal((await list('other')).missions.length,0)
const lead={action:'sales',id:crypto.randomUUID(),mission:base.id,show:'125'}
assert.equal((await request('other',lead)).status,404)
assert.equal((await request('owner',lead)).status,200)
assert.equal((await request('owner',lead)).status,409)
assert.equal((await request('owner',{id:'lead-125',action:'Approved',draft:'Reviewed draft'})).status,200)
globalThis.fetch=async()=>{throw Error('offline')}
assert.equal((await (await request('owner',{...base,id:crypto.randomUUID()})).json()).state,'Search unavailable')
globalThis.fetch=original
assert.equal((await list('owner')).directory.length,4)
console.log('Delegation, lead ownership, failure handling and review passed')
sqlite.exec(fs.readFileSync('drizzle/0003_deals.sql','utf8'))
async function crm(body,user='owner'){
 return worker.fetch(new Request(origin+'/deals',{method:body?'POST':'GET',headers:{Origin:origin,'oai-authenticated-user-id':user,'Content-Type':'application/json'},body:JSON.stringify(body)}),{DB},{props:{CONNECTORS:{invoke:async(id,action,args)=>{
  assert.equal(action,'search_email_ids')
  assert(args.query.endsWith('demo@example.org'))
  return {status:'success',result:{structuredContent:{message_ids:['sample']}}}
 }}}})
}
assert.equal((await crm(undefined,'')).status,401)
const sign=await worker.fetch(new Request(origin),{DB})
assert.match(await sign.text(),/Continue with ChatGPT/)
const record={id:'125',action:'save',stage:'Contacted',email:'demo@example.org',amount:3000,notes:'demo',proof:'ref',version:0}
assert.equal((await crm(record,'other')).status,404)
assert.equal((await crm({...record,proof:''})).status,400)
assert.equal((await crm(record)).status,200)
assert.equal((await crm(record)).status,400)
assert.equal((await (await crm({id:'125',action:'mail'})).json()).sent,true)
const saved=(await (await crm()).json()).find(r=>r.id==='125')
assert.equal(saved.due-saved.sent,4*86400000)
assert.equal((await crm({...record,version:1,stage:'Replied'})).status,200)
assert.equal((await (await crm()).json()).find(r=>r.id==='125').due,null)
assert.equal((await crm({...record,version:2,stage:'Do not contact'})).status,200)
assert.equal((await crm({...record,version:3})).status,409)
console.log('CRM, connector fixture, opt-out and follow-up checks passed')
