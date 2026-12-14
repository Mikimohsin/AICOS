// Public listings are leads for manual investigation, never evidence of buying intent.
const directory=[
 ['1532974013','Thought Behind Things with Muzamil Hasan','PK','Pakistani founders and long-form interviews'],
 ['1800005588','Better Marketing','GB','Marketing for service businesses'],
 ['1558474998','Start Your Own Business','GB','Entrepreneur interviews and small business advice'],
 ['1105145426','The How of Business','US','Practical small business education']
].map(([id,title,market,note])=>({id,title,market,note,source:'Curated',url:'https://podcasts.apple.com/'+market.toLowerCase()+'/podcast/id'+id}))
const validMarket=m=>['PK','GB','US'].includes(m)
function normalize(rows,market){
 const found=new Map()
 for(const row of rows){
  const id=row.collectionId
  if(!Number.isSafeInteger(id)||id<1||typeof row.collectionName!=='string'||!row.collectionName.trim())continue
  const date=Date.parse(row.releaseDate)
  const recent=Number.isFinite(date)&&date<=Date.now()&&Date.now()-date<60*86400000
  const count=Number.isInteger(row.trackCount)&&row.trackCount>=0?row.trackCount:0
  const note=(Number.isFinite(date)?'Listed release '+new Date(date).toISOString().slice(0,10):'Release date unknown')+' · '+count+' listed episodes'
  found.set(id,{id:String(id),title:row.collectionName.trim().slice(0,150),market,note,
   score:(recent?2:0)+(count>=12?1:0),source:'Apple search',
   url:'https://podcasts.apple.com/'+market.toLowerCase()+'/podcast/id'+id})
 }
 return [...found.values()].sort((a,b)=>b.score-a.score).slice(0,6)
}
async function research(topic,market,search=fetch){
 const params=new URLSearchParams({term:topic,country:market,media:'podcast',entity:'podcast',limit:'20'})
 const response=await search('https://itunes.apple.com/search?'+params,{
  redirect:'error',signal:AbortSignal.timeout(9000),headers:{Accept:'application/json'}})
 if(!response.ok)throw Error('Directory unavailable')
 const data=await response.json()
 if(!Array.isArray(data.results))throw Error('Invalid directory data')
 return normalize(data.results,market)
}
async function delegate(data,db,user){
 const topic=data.topic?.trim?.()
 if(!topic||topic.length>80||!validMarket(data.market))return json({error:'Select a market and a public topic.'},400)
 const now=Date.now()
 const recent=await db.prepare('SELECT count(*) AS n FROM missions WHERE owner=? AND created>?').bind(user,now-60000).all()
 if(recent.results[0].n>=5)return json({error:'Search limit reached. Try again in one minute.'},429)
 const created=await db.prepare("INSERT OR IGNORE INTO missions(owner,id,topic,market,created,state,results) VALUES(?,?,?,?,?,'Searching','[]')").bind(user,data.id,topic,data.market,now).run()
 if(!created.meta.changes)return json({error:'Mission already exists.'},409)
 let results=[],state
 try{
  results=await research(topic,data.market)
  state=results.length?'Research complete':'No matches'
 }catch{state='Search unavailable'}
 await db.prepare('UPDATE missions SET state=?,results=? WHERE owner=? AND id=?').bind(state,JSON.stringify(results),user,data.id).run()
 return json({id:data.id,topic,market:data.market,state,results,created:now})
}
async function assignSales(data,db,user){
 let pool=directory
 if(data.mission!=='starter'){
  if(typeof data.mission!=='string')return json({},400)
  const result=await db.prepare('SELECT results FROM missions WHERE owner=? AND id=?').bind(user,data.mission).all()
  pool=JSON.parse(result.results[0]?.results||'[]')
 }
 const show=pool.find(r=>r.id===data.show)
 if(CONTACTS.some(c=>c.id===data.show))return json({error:'Already in the CRM. Open Sales CRM to check your existing draft.'},409)
 if(!show)return json({error:'Unknown prospect'},404)
 const source=show.title+'\n'+show.url+'\n'+show.note+'\nCheck the latest episode and existing content before outreach.'
 const draft='Hello '+show.title+' team,\n\nWould a short written pack for a recent episode be useful? I can prepare show notes, two LinkedIn drafts and one email from an approved transcript. Would you like to see a sample outline?'
 const result=await db.prepare("INSERT OR IGNORE INTO tasks(owner,id,created,source,category,draft) VALUES(?,?,?,?,?,?)").bind(user,'lead-'+show.id,Date.now(),source,'Sales',draft).run()
 return result.meta.changes?json({id:'lead-'+show.id}):json({error:'This show already has a sales record.'},409)
}
