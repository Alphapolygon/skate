import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'

const types = {'.js':'text/javascript', '.css':'text/css', '.html':'text/html', '.woff2':'font/woff2'}
const port = Number(process.env.PORT || 5173)
createServer(async (req,res) => {
  let path = new URL(req.url,'http://localhost').pathname.replace(/^\/(skate\/)?/, '')
  if (!path) path = 'index.html'
  try {
    if (!/^(index\.html|style\.css|(?:src|vendor)\/[\w.-]+)$/.test(path)) throw Error()
    const file = await readFile(new URL(path,import.meta.url))
    res.writeHead(200,{'Content-Type':types[extname(path)] || 'text/plain'})
    res.end(file)
  } catch {res.writeHead(404).end()}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/skate/'))
