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
