import { createClient } from 'npm:@supabase/supabase-js@2.121.0'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
}
const reply = (status:number) => Response.json({ok:status===200},{status,headers})
Deno.serve(async request=>{
  if(request.method==='OPTIONS') return new Response('ok',{headers})
  if(request.method!=='POST') return reply(405)
  try {
    const {username,password}=await request.json()
    if(typeof username!=='string'||!/^[a-z0-9_]{3,32}$/.test(username)||
       typeof password!=='string'||password.length<12||password.length>128) return reply(400)
    const serverKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const db=createClient(Deno.env.get('SUPABASE_URL')!,serverKey,
      {auth:{persistSession:false,autoRefreshToken:false}})
    const ip=request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'unknown'
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(serverKey+ip))
    const key_hash=Array.from(new Uint8Array(digest)).join('-')
    const {data,error}=await db.rpc('allow_signup',{key_hash})
    if(error) return reply(503)
    if(!data) return reply(429)
    // Reserved domain, never a claim to a real email address.
    const result=await db.auth.admin.createUser({
      email:username+'@users.cinematch.invalid',password,email_confirm:true
    })
    return reply(result.error?409:200)
  } catch { return reply(400) }
})
