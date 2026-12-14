let sandbox,ready,job
function generateFor(show,field,button){
 if(job)return
 if(!sandbox&&!confirm('Download SmolLM2 and its runtime from Hugging Face and jsDelivr? About 160 MB. Use Wi-Fi. Only the public show name goes to this isolated frame.'))return
 const status=node('p','Loading model… Keep this tab open.')
 button.after(status)
 button.disabled=true
 const timer=setTimeout(()=>finishModel({error:'Timeout'}),180000)
 job={show,field,button,status,timer}
 if(!sandbox){
  sandbox=document.createElement('iframe')
  sandbox.hidden=true
  sandbox.setAttribute('sandbox','allow-scripts')
  sandbox.src='/model'
  document.body.append(sandbox)
 }else if(ready)sandbox.contentWindow.postMessage({show},'*')
}
function finishModel(result){
 if(!job)return
 const {field,button,status,timer}=job
 clearTimeout(timer)
 job=null
 button.disabled=false
 if(typeof result.text!=='string'||!result.text.trim()){
  status.textContent='Generation unavailable. The original draft is unchanged. Try Wi-Fi or a newer browser.'
  sandbox.remove();sandbox=null;ready=false
  return
 }
 status.textContent='SmolLM2 suggestion · verify every claim'
 const text=node('p',result.text.slice(0,2000))
 const apply=node('button','Use suggestion')
 apply.onclick=()=>{field.value=text.textContent;text.remove();apply.remove();status.textContent='Suggestion applied. Edit before approving.'}
 status.after(text,apply)
}
window.addEventListener('message',event=>{
 if(!sandbox||event.source!==sandbox.contentWindow||!job)return
 if(event.data?.ready){ready=true;sandbox.contentWindow.postMessage({show:job.show},'*')}
 else if(event.data)finishModel(event.data)
})
function showMission(m){
 const box=node('article','')
 box.append(node('small',m.id==='starter'?'EDITORIAL SHORTLIST · 14 DEC 2026':'CEO / RESEARCH · '+m.market+' · '+new Date(m.created).toLocaleDateString()),
 node('h2',m.topic),node('p',m.state+' · '+m.results.length+' prospects'))
 for(const lead of m.results){
  const link=node('a',lead.title)
  link.href=lead.url;link.target='_blank';link.rel='noopener noreferrer'
  const send=node('button','Assign to Sales')
  send.onclick=async()=>{
   send.disabled=true
   await sync({id:crypto.randomUUID(),action:'sales',show:lead.id,mission:m.id})
   send.disabled=false
  }
  box.append(document.createElement('hr'),link,node('p',lead.note),send)
 }
 return box
}
async function missions(){
 const response=await fetch('/missions')
 if(!response.ok)throw Error('Unable to load saved research.')
 const data=await response.json()
 const starter={id:'starter',state:'Manually sourced',topic:'Podcast shortlist',results:data.directory}
 el('reports').replaceChildren(...data.missions.slice(0,1).map(showMission),showMission(starter),...data.missions.slice(1).map(showMission))
}
el('delegate').onclick=async()=>{
 const topic=el('topic').value.trim()
 if(!topic)return
 el('delegate').disabled=true
 el('progress').textContent='CEO assigned Research to check Apple Podcasts…'
 try{
  const result=await api({action:'delegate',id:crypto.randomUUID(),market:el('market').value,topic})
  el('progress').textContent=result.state+' · '+result.results.length+' listings. Select a prospect to prepare a draft.'
  await missions()
 }catch(e){el('progress').textContent=e.message}
 finally{el('delegate').disabled=false}
}
missions().catch(e=>el('progress').textContent=e.message)
