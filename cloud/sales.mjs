const stages=['Prospect','Draft ready','Contacted','Replied','Proposal','Won','Lost','Do not contact']
const allowedEmail=/^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/
async function deals(db,user){
 const tasks=(await db.prepare("SELECT id,source,draft,state FROM tasks WHERE owner=? AND category='Sales' ORDER BY created DESC LIMIT 200").bind(user).all()).results
 const entries=new Map(CONTACTS.map(c=>[c.id,{...c,stage:'Draft ready',seed:true}]))
 for(const task of tasks){
  const id=task.id.slice(5)
  if(!entries.has(id))entries.set(id,{id,name:task.source.split('\n')[0],email:'',stage:task.state==='Approved'?'Draft ready':'Prospect',subject:'Written content for your podcast',body:task.state==='Approved'?task.draft:''})
 }
 const saved=(await db.prepare('SELECT id,email,stage,amount,notes,proof,updated,sent,version FROM deals WHERE owner=?').bind(user).all()).results
 for(const row of saved)if(entries.has(row.id))Object.assign(entries.get(row.id),row)
 return [...entries.values()].map(c=>({...c,due:c.stage==='Contacted'&&c.sent?c.sent+4*86400000:null}))
}
async function manage(data,db,user,binding){
 const card=(await deals(db,user)).find(c=>c.id===data.id)
 if(!card)return json({error:'Unknown lead'},404)
 if(data.action==='mail'){
  if(!card.email||!allowedEmail.test(card.email)||!binding)return json({error:'Mailbox unavailable. Check Gmail directly.'},503)
  const result={}
  for(const [kind,query] of Object.entries({draft:'in:drafts to:',sent:'in:sent to:',reply:'from:'})){
   const response=await binding.invoke('connector_2128aebfecb84f64a069897515042a44','search_email_ids',{query:query+card.email,max_results:1})
   if(response.status!=='success')return json({error:'Gmail check incomplete. No status changed.',status:response.status},502)
   const ids=response.result?.structuredContent?.message_ids
   if(!Array.isArray(ids))return json({error:'Unconfirmed mailbox result.'},502)
   result[kind]=ids.length>0
  }
  return json(result)
 }
 const {email,stage,amount,notes,proof,version}=data
 if(typeof email!=='string'||email.length>254||(email&&!allowedEmail.test(email))||
    !stages.includes(stage)||!Number.isSafeInteger(amount)||amount<0||amount>100000000||
    typeof notes!=='string'||notes.length>600||typeof proof!=='string'||proof.length>150||
    !Number.isSafeInteger(version)||version!==(card.version||0))return json({error:'Check fields or reload the latest version.'},400)
 if(card.stage==='Do not contact'&&(stage!==card.stage||email!==card.email))return json({error:'Opt-out locked.'},409)
 if(['Contacted','Replied','Proposal','Won'].includes(stage)&&!proof.trim())return json({error:'Add the Gmail thread or deal reference first.'},400)
 if(stage==='Won'&&!amount)return json({error:'Add the agreed value in PKR.'},400)
 const now=Date.now()
 const sent=stage==='Contacted'?(card.sent||now):card.sent||null
 const info=await db.prepare(`INSERT INTO deals(owner,id,email,stage,amount,notes,proof,updated,sent,version)
 VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner,id) DO UPDATE SET email=excluded.email,stage=excluded.stage,
 amount=excluded.amount,notes=excluded.notes,proof=excluded.proof,updated=excluded.updated,sent=excluded.sent,
 version=excluded.version WHERE deals.version=excluded.version-1`).bind(user,data.id,email,stage,amount,notes,proof,now,sent,version+1).run()
 return info.meta.changes?json({saved:true}):json({error:'Changed elsewhere. Reload.'},409)
}
