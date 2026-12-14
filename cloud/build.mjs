import fs from 'node:fs'
const read=name=>fs.readFileSync(name,'utf8')
fs.mkdirSync('dist/server',{recursive:true})
const page=read('index.html').replace('/* CEO */',()=>read('ceo.js'))
const code='const PAGE='+JSON.stringify(page)+',MODEL_PAGE='+JSON.stringify(read('model.html'))+';\n'
fs.writeFileSync('dist/server/index.js',code+read('research.mjs')+'\n'+read('worker.mjs'))
