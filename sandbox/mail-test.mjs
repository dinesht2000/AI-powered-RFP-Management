import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const nodemailer=createRequire(new URL('../backend/package.json',import.meta.url))('nodemailer')
const token=readFileSync(new URL('./.data/local-token',import.meta.url),'utf8').trim()
const api=async(path,body)=>{
 const r=await fetch('http://127.0.0.1:4380/api/'+path,{method:body?'POST':'GET',redirect:'error',body:JSON.stringify(body),headers:{'Content-Type':'application/json',Authorization:'Basic '+Buffer.from('founder:'+token).toString('base64')}})
 const json=await r.json()
 assert(r.ok,JSON.stringify(json))
 return json.data
}
const inbox=async()=> (await (await fetch('http://127.0.0.1:8025/api/v1/messages')).json()).messages
const rfp=(await api('rfps')).find(r=>r.rfp_number==='RFP-LOCAL-01')||await api('rfps',{title:'Studio office chairs',rfp_number:'RFP-LOCAL-01',description:'Supply and deliver 20 adjustable chairs. Include lead time, warranty and payment terms.'})
const vendors=[]
for(const [name,company_name] of [['Riya','Cedar Office'],['Arun','Maple Works']]){
 const email=name.toLowerCase()+'@example.test'
 vendors.push((await api('vendors')).find(v=>v.email===email)||await api('vendors',{name,company_name,email,status:'active'}))
}
const subject='Invitation · '+rfp.rfp_number
const input={rfpId:rfp.id,vendorIds:vendors.map(v=>v.id),subject,body:'Hello {vendor_name},\n\n'+rfp.description+'\n\nPlease reply to buyer@rfp.test.\nProcurement team'}
for(let i=0;i<2;i++)assert.equal((await api('vendors/send-rfp',input)).sent,2)
const mail=await inbox()
assert.equal(mail.filter(m=>m.Subject===subject).length,2)
const smtp=nodemailer.createTransport({host:'127.0.0.1',port:1025,secure:false})
for(const [i,vendor] of vendors.entries()){
 const invite=mail.find(m=>m.Subject===subject&&m.To[0].Address===vendor.email)
 const msg=await (await fetch('http://127.0.0.1:8025/api/v1/message/'+invite.ID)).json()
 assert(msg.Text.includes('Hello '+vendor.name+','))
 if(!mail.some(m=>m.From.Address===vendor.email&&m.Subject==='Re: '+subject)){
 await smtp.sendMail({from:vendor.email,to:'buyer@rfp.test',subject:'Re: '+subject,messageId:'<rfp-local-01-'+i+'@example.test>',text:'Summary: 20 adjustable office chairs with delivery\nTotal Price: USD '+(i?2850:2600)+'\nDelivery Terms: '+(i?7:14)+' days\nPayment Terms: Net 30\nWarranty: '+(i?5:3)+' years'})
 }
}
for(let i=0;i<2;i++)await api('emails/check',{})
const replies=(await api('emails/received')).emails.filter(m=>m.subject==='Re: '+subject)
assert.equal(replies.length,2)
assert(replies.every(r=>r.rfp_id===rfp.id&&vendors.some(v=>v.id===r.vendor_id)))
console.log('SMTP: 2 personalized invitations, 2 matched replies, duplicate-free replay')
