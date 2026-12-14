import fs from 'node:fs'
const read=name=>fs.readFileSync(name,'utf8')
fs.mkdirSync('dist/server',{recursive:true})
fs.writeFileSync('dist/server/index.js','const PAGE='+JSON.stringify(read('index.html'))+';\n'+read('worker.mjs'))
