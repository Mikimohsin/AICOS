const pipeline=['Prospect','Draft ready','Contacted','Replied','Proposal','Won','Lost','Do not contact']
async function crmRequest(body){
 const response=await fetch('/deals',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
 const data=await response.json()
 if(!response.ok)throw Object.assign(Error(data.error||'Reload the private site.'),{status:data.status})
 return data
}
function link(text,url){
 const a=node('a',text);a.href=url;a.rel='noopener noreferrer';a.target='_blank';return a
}
function contact(c){
 const card=node('details',''), title=node('summary',c.name+' · '+c.stage)
 const form=node('div',''), message=node('p','')
 card.append(title,form)
 form.append(link('Check public listing',c.url||'https://podcasts.apple.com/us/podcast/id'+c.id))
 function input(label,value,kind='input'){
  const n=node('label',label), f=node(kind,'')
  f.value=value||'';n.append(f);form.append(n);return f
 }
 const email=input('Business email',c.email)
 email.type='email'
 if(c.sent)form.append(node('p','Sent · '+new Date(c.sent).toLocaleString()))
 const stage=input('Stage',null,'select')
 for(const s of pipeline)stage.append(new Option(s,s))
 stage.value=c.stage
 const amount=input('Deal value · PKR',c.amount);amount.type='number';amount.min=0
 const proof=input('Sent email or deal reference',c.proof)
 const notes=input('Notes',c.notes,'textarea')
 notes.maxLength=600
 const save=node('button','Save deal');save.className='primary'
 save.onclick=async()=>{
  if(stage.value==='Do not contact'&&c.stage!==stage.value&&!confirm('Lock this prospect against outreach?'))return
  save.disabled=true
  try{
   await crmRequest({action:'save',id:c.id,version:c.version||0,email:email.value.trim(),stage:stage.value,amount:Number(amount.value),proof:proof.value,notes:notes.value})
   await refreshDeals()
  }catch(e){message.textContent=e.message;save.disabled=false}
 }
 form.append(save,message)
 if(c.email){
  const check=node('button','Check Gmail')
  check.onclick=async()=>{
   check.disabled=true
   try{
    const r=await crmRequest({action:'mail',id:c.id})
    message.textContent='Address matches · '+['draft','sent','reply'].map(k=>k+' '+(r[k]?'found':'none')).join(' / ')+'. Verify the exact thread before updating.'
   }catch(e){
    message.textContent=e.message
    if(e.status==='reauthentication_required'){
     const login=link('Connect Gmail','/signin-with-chatgpt?return_to=/')
     login.target='_top';message.append(login)
    }
   }finally{check.disabled=false}
  }
  form.append(check)
 }
 if(c.due)form.append(node('p','Follow-up review from '+new Date(c.due).toLocaleDateString()+'. Check for replies before using a draft.'))
 if(c.stage!=='Do not contact'&&c.stage!=='Lost'&&c.stage!=='Won'&&c.email){
  form.append(node('p',''),link('Open Gmail thread search','https://mail.google.com/mail/u/0/#search/'+encodeURIComponent('{from:'+c.email+' to:'+c.email+'}')))
  if(c.body&&c.stage==='Draft ready'){
   const preview=node('p',c.body);preview.style.whiteSpace='pre-wrap';form.append(preview)
   if(!c.seed)form.append(link('Compose in email app','mailto:'+c.email+'?subject='+encodeURIComponent(c.subject)+'&body='+encodeURIComponent(c.body)))
  }
  if(c.due&&Date.now()>=c.due)form.append(node('p','Suggested follow-up: Would a sample outline for one episode be useful? If this is not a priority, I will leave it here.'))
 }
 return card
}
async function refreshDeals(){
 const cards=await crmRequest()
 const sum=cards.filter(c=>c.stage==='Won').reduce((s,c)=>s+c.amount,0)
 el('counts').textContent=cards.length+' leads · '+cards.filter(c=>c.due&&c.due<=Date.now()).length+' due · PKR '+sum.toLocaleString()+' won'
 el('deals').replaceChildren(...cards.map(contact))
}
el('reload').onclick=()=>refreshDeals().catch(e=>el('counts').textContent=e.message)
el('reload').onclick()
