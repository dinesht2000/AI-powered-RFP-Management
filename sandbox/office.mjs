import { createRequire } from 'node:module'
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'

const root=fileURLToPath(new URL('../',import.meta.url))
const require=createRequire(root+'backend/package.json')
const mongoose=require('mongoose')
const express=require('express')
const { MongoMemoryServer }=require('mongodb-memory-server-core')
const folder=fileURLToPath(new URL('./.data/',import.meta.url))
mkdirSync(folder+'db',{recursive:true,mode:0o700})
const tokenPath=folder+'local-token'
try { writeFileSync(tokenPath,randomBytes(32).toString('base64url'),{mode:0o600,flag:'wx'}) }
catch(err){ if(err.code!=='EEXIST') throw err }
const token=readFileSync(tokenPath,'utf8').trim()
const url='http://127.0.0.1:4380'
const mailbox='buyer@rfp.test'
const users=JSON.stringify([{username:'founder',role:'admin',tokenHash:createHash('sha256').update(token).digest('hex')}])
// Never inherit external providers or database credentials in the local sandbox.
for (const key of Object.keys(process.env)) {
  if (/^(SMTP_|EMAIL_|IMAP_|OPENAI_|ANTHROPIC_|AI_|MONGO)/.test(key)) delete process.env[key]
}
Object.assign(process.env,{FRONTEND_URL:url,NODE_ENV:'development',RFP_USERS_JSON:users,
  SMTP_HOST:'127.0.0.1',SMTP_PORT:'1025',EMAIL_FROM:mailbox})
const api=async path=>{
  const response=await fetch('http://127.0.0.1:8025/api/v1/'+path,{redirect:'error',signal:AbortSignal.timeout(5000)})
  if(!response.ok)throw Error('Mailpit returned '+response.status)
  return response.json()
}
await api('info')
const mongo=await MongoMemoryServer.create({instance:{dbPath:folder+'db',storageEngine:'wiredTiger',dbName:'rfp'},binary:{downloadDir:resolve(root,'backend/node_modules/.cache/mongodb-memory-server')}})
const {createApp}=require('./dist/src/app.js')
const {authenticate,admin}=require('./dist/src/middleware/access.js')
const {EmailReceiverService}=require('./dist/src/services/emailReceiverService.js')
const receiver=new EmailReceiverService()
await mongoose.connect(mongo.getUri('rfp'))
await Promise.all(Object.values(mongoose.models).map(m=>m.init()))
const app=express()
app.use((req,res,next)=>{
  if(req.headers.host!=='127.0.0.1:4380') return res.sendStatus(403)
  next()
})
app.get('/api/session',authenticate(users,url),(_req,res)=>res.set('Cache-Control','no-store').json({data:{...res.locals.user,localMailpit:true}}))
// The sandbox sends only to Mailpit, never to a vendor's SMTP server.
const smtp=require('nodemailer').createTransport({host:'127.0.0.1',port:1025,secure:false})
app.post('/api/local/reply/:id',authenticate(users,url),admin,express.json({limit:'32kb'}),async(req,res)=>{
  try{
    const text=req.body?.text
    if(typeof text!=='string'||!text.trim()||!mongoose.isObjectIdOrHexString(req.params.id))return res.sendStatus(400)
    const invite=await mongoose.model('EmailLog').findOne({_id:req.params.id,status:'sent',email_type:'rfp_invitation'})
    if(!invite)return res.sendStatus(404)
    await smtp.sendMail({from:invite.recipient_email,to:mailbox,subject:'Re: '+invite.subject,text})
    res.json({data:{sent:true}})
  }catch{res.status(503).json({error:'Mailpit unavailable.'})}
})
app.post('/api/emails/check',authenticate(users,url),admin,async (_req,res)=>{
  try{
    const inbox=await api('search?query='+encodeURIComponent('to:'+mailbox)+'&limit=100')
    let total=0
    for(const {ID} of inbox.messages){
      const msg=await api('message/'+encodeURIComponent(ID))
      if(!msg.To.some(t=>t.Address.toLowerCase()===mailbox)||!msg.Text?.trim())continue
      await receiver.processManualEmail({from:{address:msg.From.Address,name:msg.From.Name},to:[mailbox],
        messageId:msg.MessageID||ID,subject:msg.Subject,body:msg.Text,date:new Date(msg.Date)})
      total++
    }
    res.json({data:{total}})
  }catch{res.status(503).json({error:'Unable to import the local Mailpit inbox.'})}
})
app.use(express.static(root+'frontend/dist'))
app.get(/^(?!\/api(?:\/|$)|\/health$).*/,(_req,res)=>res.sendFile(root+'frontend/dist/index.html'))
app.use(createApp())
const server=app.listen(4380,'127.0.0.1')
await once(server,'listening')
console.log('RFP local sandbox',url)
async function stop(){
  server.close()
  await mongoose.disconnect()
  await mongo.stop({doCleanup:false})
}
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
