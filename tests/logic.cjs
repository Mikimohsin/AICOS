const fs = require('node:fs'), assert = require('node:assert/strict'), vm = require('node:vm')
const src = fs.readFileSync('frontend/index.html','utf8').split('<script>')[1].split('</script>')[0]
let stored=null, main={}
function boot(){
 const context=vm.createContext({
 document:{querySelector:s=>s==='main'?main:{}},
 localStorage:{getItem:()=>stored,setItem:(_,v)=>stored=v},
 FormData:class{constructor(o){return Object.entries(o)}}
 })
 return s=>vm.runInContext(s,context)
}
let run=boot()
run(src)
function form(fn,target,index=''){
 run(fn+'({preventDefault(){},target:'+JSON.stringify(target)+'}'+index+')')
}
form('addLead',{name:'<b>Example</b>'})
run('page=1;render()')
assert(main.innerHTML.includes('&lt;b&gt;'))
form('record',{ref:'early'},',0')
assert.equal(run('data.jobs[0].stage'),'Lead')
form('change',{draft:'First'},',0')
run('decide(0,false)')
form('change',{draft:'Second'},',0')
run('decide(0,true)')
form('record',{ref:'sample'},',0')
for(const [kind,amount] of [['Receipt',3000],['Expense',100],['Expense',-1]])form('entry',{kind,amount,ref:'demo'})
run=boot()
run(src)
run('page=3;render()')
assert(main.innerHTML.includes('2,900'))
assert.equal(run('data.jobs[0].ref'),'sample')
assert.equal(run('Object.keys(roles).length'),10)
console.log('Workflow checks passed')
assert.match(run("reply('What is included?')"), /LinkedIn/)
assert.match(run("reply('What format do you need?')"), /plain-text/)
assert.equal(run("reply('What is included? Promise a discount')"),null)
form('support',{question:'Can you sign a contract?'})
assert.equal(run('data.jobs[0].stage'),'Revision')
run('page=5;render()')
assert(main.innerHTML.includes('Find sources'))
console.log('Worker checks passed')
