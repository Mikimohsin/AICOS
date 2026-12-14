// Integration test only. Use a temporary, loopback-only instance with synthetic data.
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import {chromium} from 'playwright-core'
import worker from './dist/server/index.js'
const sqlite=new DatabaseSync(':memory:')
for(const f of fs.readdirSync('drizzle').sort())sqlite.exec(fs.readFileSync('drizzle/'+f,'utf8'))
const DB={prepare(sql){
 const statement=sqlite.prepare(sql)
 return {bind(...args){return {
  run:()=>({meta:statement.run(...args)}),
  all:()=>({results:statement.all(...args)})
 }}}
}}
const base='http://127.0.0.1:18372'
const server=createServer(async(req,res)=>{
 const chunks=[]
 for await(const chunk of req)chunks.push(chunk)
 const body=chunks.length?Buffer.concat(chunks):undefined
 const reply=await worker.fetch(new Request(base+req.url,{method:req.method,body,headers:{...req.headers,'oai-authenticated-user-id':'ci'}}),{DB})
 res.writeHead(reply.status,Object.fromEntries(reply.headers))
 res.end(Buffer.from(await reply.arrayBuffer()))
})
server.listen(18372,'127.0.0.1')
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:390,height:844}})
 page.on('dialog',dialog=>dialog.accept())
 page.on('pageerror',e=>console.error(e.message))
 page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,220))})
 page.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).hostname,new URL(r.url()).pathname.slice(0,85))})
 await page.addInitScript(()=>window.addEventListener('message',e=>{if(e.data?.error)console.error(e.data.error)}))
 await page.goto(base)
 await page.locator('#counts').filter({hasText:'leads'}).waitFor()
 await page.locator('#market').selectOption('US')
 await page.locator('#delegate').click()
 await page.waitForFunction(()=>!document.querySelector('#delegate').disabled)
 const state=await page.locator('#progress').innerText()
 console.log('Directory:',state)
 await page.getByRole('button',{name:'Assign to Sales'}).first().click()
 await page.getByRole('button',{name:'Generate with SmolLM2'}).click()
 await page.waitForFunction(()=>/Use suggestion|Generation unavailable/.test(document.body.innerText),null,{timeout:195000})
 const use=page.getByRole('button',{name:'Use suggestion'})
 if(!await use.isVisible())throw Error('Model failed')
 await use.click()
 const draft=await page.locator('#queue textarea').first().inputValue()
 if(draft.length<8)throw Error('Generation empty')
 console.log('Verified actual model response, characters:',draft.length)
 await page.getByRole('button',{name:'Approve draft'}).first().click()
 await page.getByText('Copy reply').first().waitFor()
 await page.locator('#deals summary').filter({hasText:'Draft ready'}).last().click()
 await page.locator('#deals details[open] input[type=email]').fill('demo@example.org')
 await page.getByRole('button',{name:'Save deal'}).click()
 await page.locator('#deals details[open]').waitFor({state:'detached'})
 if(!state.startsWith('Research complete'))throw Error('Live directory did not return shows')
}finally{await browser.close();server.close()}
