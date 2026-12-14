// Multinomial Naive Bayes with Laplace smoothing. Synthetic examples only.
const examples = {
  Deliverables: ['what is included in the package','do you write show notes','what content will i receive','does this include an email newsletter','can you create linkedin posts','how many posts come with the pack','what deliverables are included','what services do you offer'],
  Intake: ['how do i provide the transcript','what file format do you need','where should i upload my recording','what do you need to start','can i submit audio files','do you accept a text document','should i send the transcript','can you use a video link'],
  Revision: ['please revise the introduction','can you edit the post','change my newsletter draft','please correct this mistake','rewrite the headline','i want different wording','please update the title','how do i request revisions'],
  Schedule: ['when can you deliver','what is your turnaround time','i need this by friday','what is the deadline','how long does it take','is expedited delivery possible','when will my order arrive','can you finish tomorrow'],
  Commercial: ['how much does it cost','can you offer a discount','what is your price','please send a quote','i need an invoice','can we negotiate your rates','how much for a monthly plan','can i pay later']
}
const tokenize = s => (s.toLowerCase().match(/[a-z]+/g)||[]).filter(w=>!('a an the for in is it i to you your do can how my this please are what will does we'.split(' ').includes(w)))
const vocabulary = new Set()
const model = Object.entries(examples).map(([name,rows])=>{
  const tokens=rows.flatMap(tokenize), counts=new Map()
  for(const word of tokens){
    counts.set(word,(counts.get(word)||0)+1)
    vocabulary.add(word)
  }
  return {name,counts,total:tokens.length}
})
const drafts = {
  Deliverables:'The proposed podcast pack includes show notes, two LinkedIn posts and one email draft. Which audience should the writing address?',
  Intake:'A plain-text transcript works well. Please confirm that you have permission to use it. We can agree on a private transfer method before you share any files.',
  Revision:'Thanks for the feedback. Which passage should change, and what tone would you prefer?',
  Schedule:'What is your preferred delivery date and time zone? I will need to confirm availability before agreeing to a deadline.',
  Commercial:'How many episodes do you need each month, and how long are the transcripts? Pricing needs owner confirmation.',
  Unclear:'Could you share a little more detail about the podcast task and the outcome you need?',
  Sensitive:''
}
function classify(text){
  if(/\b(refunds?|payments?|bank|passwords?|legal|contracts?|credentials?|agreements?|lawsuit|confidential|cards?|private|transfers?|dispute|cancel|guarantee)\b/i.test(text))return 'Sensitive'
  const words=[...new Set(tokenize(text).filter(w=>vocabulary.has(w)))]
  const scores=model.map(m=>({name:m.name,score:words.reduce((s,w)=>s+Math.log(((m.counts.get(w)||0)+1)/(m.total+vocabulary.size)),0)})).sort((a,b)=>b.score-a.score)
  return scores[0].score-scores[1].score<0.55?'Unclear':scores[0].name
}
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}})
async function route(req,env,ctx){
 const url=new URL(req.url), user=req.headers.get('oai-authenticated-user-id')
 if(!user&&req.method==='GET'&&url.pathname==='/')return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><main style="font:18px system-ui;margin:12% auto;max-width:420px;padding:24px"><h1>AICOS</h1><p>Sign in to open the private sales desk.</p><a target="_top" href="/signin-with-chatgpt?return_to=/">Continue with ChatGPT</a><p>If the preview stays blank, open this site in Chrome.</p></main>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})
 if(!user)return json({error:'Sign in required'},401)
 if(req.method==='GET' && url.pathname==='/model')return new Response(MODEL_PAGE,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net blob:; connect-src https://cdn.jsdelivr.net https://huggingface.co https://*.huggingface.co https://*.hf.co; worker-src blob:; frame-ancestors 'self'"}})
 if(req.method==='GET' && url.pathname==='/missions'){
  const rows=await env.DB.prepare('SELECT id,topic,market,created,state,results FROM missions WHERE owner=? ORDER BY created DESC LIMIT 10').bind(user).all()
  return json({directory,missions:rows.results.map(m=>({...m,results:JSON.parse(m.results)}))})
 }
 if(req.method==='GET' && url.pathname==='/')return new Response(PAGE,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'"}})
 if(req.method==='GET'&&url.pathname==='/deals')return json(await deals(env.DB,user))
 if(url.pathname!=='/tasks'&&url.pathname!=='/deals')return json({},404)
 const db=env.DB
 if(req.method==='GET'){
  const rows=await db.prepare("SELECT id,source,created,state,draft,category,decided FROM tasks WHERE owner=? ORDER BY state='Review' DESC,created DESC LIMIT 100").bind(user).all()
  return json(rows.results)
 }
 if(req.method!=='POST'||req.headers.get('Origin')!==url.origin||req.headers.get('Content-Type')!=='application/json')return json({},403)
 const size=Number(req.headers.get('content-length'))
 if(size>16000)return json({},413)
 const raw=await req.text()
 if(raw.length>16000)return json({},413)
 let data
 try{data=JSON.parse(raw)}catch{return json({},400)}
 if(url.pathname==='/deals'){
  if(!['save','mail'].includes(data?.action)||typeof data.id!=='string')return json({},400)
  return manage(data,db,user,ctx?.props?.CONNECTORS)
 }
 if(typeof data?.id!=='string'||!/^([a-f0-9-]{36}|lead-[0-9]{1,16})$/.test(data.id))return json({},400)
 if(data.action==='delegate')return delegate(data,db,user)
 if(data.action==='sales')return assignSales(data,db,user)
 if(data.action==='create'&&data.id.startsWith('lead-'))return json({},400)
 let info
 if(data.action==='create'){
  if(typeof data.text!=='string'||!data.text.trim()||data.text.length>1500)return json({error:'Enter 1–1500 characters.'},400)
  const source=data.text.trim(),category=classify(source)
  info=await db.prepare('INSERT OR IGNORE INTO tasks(owner,id,created,source,category,draft) VALUES(?,?,?,?,?,?)').bind(user,data.id,Date.now(),source,category,drafts[category]).run()
 }else{
  if(!['Approved','Rejected'].includes(data.action)||typeof data.draft!=='string'||data.draft.length>2000||(data.action==='Approved'&&!data.draft.trim()))return json({error:'A draft is required for approval.'},400)
  info=await db.prepare("UPDATE tasks SET state=?,draft=?,decided=? WHERE owner=? AND id=? AND state='Review'").bind(data.action,data.draft.trim(),Date.now(),user,data.id).run()
 }
 return info.meta.changes===1?json({id:data.id}):json({error:'Already processed. Refresh the page.'},409)
}
export default {async fetch(req,env,ctx){try{return await route(req,env,ctx)}catch{return json({error:'Storage unavailable. Refresh before retrying.'},503)}}}
