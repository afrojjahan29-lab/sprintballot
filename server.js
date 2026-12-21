'use strict'
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { project, apply } = require('./domain.js')

function createServer(file = path.join(__dirname, 'state.json')) {
  const clients = new Set()
  const fresh = { revision: 0, rows: project.seed, history: [], receipts: [] }
  let state = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fresh
  if (state.project && state.project !== project.id) throw Error('Wrong project data file')
  const snapshot = () => JSON.stringify({ ...state, receipts: undefined })
  const frame = () => 'id: ' + state.revision + '\ndata: ' + snapshot() + '\n\n'
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'")
    const json = (code, data) => {
      res.writeHead(code, {'Content-Type':'application/json'})
      res.end(JSON.stringify(data))
    }
    if (req.method === 'GET') {
      if (req.url === '/health') return json(200, {ok:true, revision:state.revision})
      if (req.url === '/state') return json(200, JSON.parse(snapshot()))
      if (req.url === '/events') {
        res.writeHead(200, {'Content-Type':'text/event-stream','X-Accel-Buffering':'no'})
        res.write(frame())
        clients.add(res)
        res.on('close',()=>clients.delete(res))
        return
      }
      const assets = new Map([['/','index.html'],['/domain.js','domain.js'],['/client.js','client.js']])
      if (assets.has(req.url)) {
        res.writeHead(200, {'Content-Type': req.url==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8'})
        return res.end(fs.readFileSync(path.join(__dirname,assets.get(req.url))))
      }
    }
    if (req.method !== 'POST' || req.url !== '/commands') return json(404,{error:'Unknown route'})
    if (req.headers['content-type'] !== 'application/json') return json(415,{error:'Send application/json'})
    if (req.headers.origin && req.headers.origin !== 'http://'+req.headers.host) return json(403,{error:'Origin mismatch'})
    let raw = ''
    req.setEncoding('utf8')
    try {
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 4096) return json(413,{error:'Payload too large'})
      }
      const {id,revision,values} = JSON.parse(raw)
      if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,64}$/.test(id)) throw Error('Invalid command ID')
      const signature = JSON.stringify(values)
      const prior = state.receipts.find(r=>r.id===id)
      if (prior) return prior.signature===signature ? json(200,{revision:prior.revision,replayed:true}) : json(409,{error:'ID reused'})
      if (revision !== state.revision) return json(409,{error:'State changed. Review the latest data and submit again.'})
      const rows = apply(state.rows,values)
      const entry = {at:new Date().toISOString(),values}
      const next = {
        project:project.id,revision:revision+1,rows,
        history:[entry,...state.history].slice(0,40),
        receipts:[{id,signature,revision:revision+1},...state.receipts].slice(0,512)
      }
      // No await between checking the revision and committing the replacement.
      const tmp = file+'.'+randomUUID()+'.tmp'
      try {
        fs.writeFileSync(tmp,JSON.stringify(next),{flush:true})
        fs.renameSync(tmp,file)
      } catch {
        fs.rmSync(tmp,{force:true})
        return json(500,{error:'Could not save changes'})
      }
      state=next
      const message = frame()
      for (const stream of clients) if (stream.writableLength > 262144) stream.destroy(); else stream.write(message)
      return json(201,{revision:state.revision})
    } catch (e) {
      json(400,{error:e instanceof SyntaxError?'Malformed JSON':e.message})
    }
  })
  const timer = setInterval(()=>{for(const stream of clients)stream.write(': ping\n\n')},15000)
  timer.unref()
  server.on('close',()=>clearInterval(timer))
  return server
}
module.exports = createServer
if (require.main===module) {
  const port = Number(process.env.PORT || project.port)
  createServer().listen(port,'127.0.0.1',()=>console.log(project.name+' http://127.0.0.1:'+port))
}

