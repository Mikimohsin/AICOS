import fs from 'node:fs'
const read=name=>fs.readFileSync(name,'utf8')
fs.mkdirSync('dist/server',{recursive:true})
const page=read('index.html').replace('/* CEO */',()=>read('ceo.js')+'\n'+read('crm.js'))
const contacts=fs.existsSync('contacts.private.json')?JSON.parse(read('contacts.private.json')):[]
const code='const CONTACTS='+JSON.stringify(contacts)+',PAGE='+JSON.stringify(page)+',MODEL_PAGE='+JSON.stringify(read('model.html'))+';\n'
fs.writeFileSync('dist/server/index.js',code+read('research.mjs')+'\n'+read('sales.mjs')+'\n'+read('worker.mjs'))
if(fs.existsSync('.openai/hosting.json')){
 fs.mkdirSync('dist/.openai',{recursive:true})
 fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
}
