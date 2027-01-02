import { Hono } from 'hono';
import { hashPassword, verifyPassword } from './password';
import { createOpaqueToken, createSession, findSessionUser, hashToken, sessionCookie } from './session';
import { registerGoogleAuthRoutes } from './google';
import { registerYouTubeAuthRoutes } from './youtube';

const WINDOW = 900000;
const enc = new TextEncoder();
const ok = (c:any,data:any,status=200)=>c.json({success:true,data,meta:{requestId:c.get('requestId')}},status);
const fail = (c:any,status:number,code:string,message:string)=>c.json({success:false,error:{code,message},meta:{requestId:c.get('requestId')}},status);
const originOk = (c:any)=>!c.req.header('Origin')||c.req.header('Origin')===new URL(c.req.url).origin;
const emailOf = (v:unknown):string|null=>{if(typeof v!=='string')return null;const s=v.trim().toLowerCase();return s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)?s:null};
const passwordOk=(v:unknown):v is string=>typeof v==='string'&&Array.from(v).length>=12&&enc.encode(v).length<=1024;
async function sha(value:string){const d=await crypto.subtle.digest('SHA-256',enc.encode(value));return [...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function permit(db:D1Database,action:string,ip:string,identity:string,limit:number){
 const key=await sha(action+':'+ip+':'+identity),now=Date.now();
 const row=await db.prepare(`INSERT INTO auth_rate_limits(bucket_key,window_started_at,attempts) VALUES(?,?,1)
 ON CONFLICT(bucket_key) DO UPDATE SET attempts=CASE WHEN window_started_at<=? THEN 1 ELSE attempts+1 END,
 window_started_at=CASE WHEN window_started_at<=? THEN ? ELSE window_started_at END RETURNING attempts`)
 .bind(key,now,now-WINDOW,now-WINDOW,now).first<{attempts:number}>();
 return Number(row?.attempts??limit+1)<=limit;
}
const ip=(c:any)=>c.req.header('CF-Connecting-IP')??'unknown';
const logAuthFailure=(c:any,event:string,error:unknown)=>console.error(JSON.stringify({event,requestId:c.get('requestId'),message:error instanceof Error?error.message:'unknown'}));

async function sendEmailVerification(c: any, userId: string, email: string): Promise<boolean> {
 const apiKey = c.env.RESEND_API_KEY;
 const from = c.env.AUTH_EMAIL_FROM;
 const configuredBase = c.env.APP_BASE_URL;
 if (typeof apiKey !== 'string' || !apiKey || typeof from !== 'string' || !from || typeof configuredBase !== 'string') return false;
 let base: URL;
 try {
  base = new URL(configuredBase);
  if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password ||
    (base.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(base.hostname))) return false;
 } catch { return false; }
 const token = createOpaqueToken();
 const id = crypto.randomUUID();
 const now = Date.now();
 await c.env.DB.prepare('DELETE FROM email_verification_tokens WHERE user_id = ? AND consumed_at IS NULL').bind(userId).run();
 await c.env.DB.prepare(
  'INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)'
 ).bind(id, userId, await hashToken(token), now + 24 * 60 * 60 * 1000).run();
 const verificationUrl = new URL('/api/v1/auth/email/verify?token=' + encodeURIComponent(token), base.origin).toString();
 try {
  const response = await fetch('https://api.resend.com/emails', {
   method: 'POST',
   headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
   body: JSON.stringify({
    from,
    to: [email],
    subject: 'Verify your KAIRO email',
    html: '<p>Thanks for creating a KAIRO account.</p><p><a href="' + verificationUrl + '">Verify your email address</a></p><p>This link expires in 24 hours. You can continue using KAIRO while your email is unverified.</p>',
   }),
   signal: AbortSignal.timeout(10000),
  });
  if (response.ok) return true;
 } catch { /* account creation should succeed even when mail delivery is temporarily unavailable */ }
 await c.env.DB.prepare('DELETE FROM email_verification_tokens WHERE id = ?').bind(id).run();
 return false;
}

function verificationRedirect(c: any, status: string): Response {
 const fallback = new URL(c.req.url).origin;
 let origin = fallback;
 if (typeof c.env.APP_BASE_URL === 'string') {
  try {
   const configured = new URL(c.env.APP_BASE_URL);
   if (['https:', 'http:'].includes(configured.protocol) &&
     !(configured.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(configured.hostname))) origin = configured.origin;
  } catch { /* use the current application origin */ }
 }
 return c.redirect(new URL('/verify-email?status=' + encodeURIComponent(status), origin).toString(), 302);
}


export function registerAuthRoutes(app:Hono<any>){
 app.post('/api/v1/auth/register',async(c:any)=>{
  if(!originOk(c))return fail(c,403,'ORIGIN_FORBIDDEN','This request origin is not allowed.');
  let b:any;try{b=await c.req.json()}catch{return fail(c,400,'VALIDATION_ERROR','Provide valid JSON.')}
  const email=emailOf(b.email),name=typeof b.displayName==='string'?b.displayName.trim():'';
  if(!email||name.length<2||name.length>40||!passwordOk(b.password))return fail(c,400,'VALIDATION_ERROR','Enter a valid email, display name (2–40 characters), and password (at least 12 characters).');
  try{
   if(!await permit(c.env.DB,'register',ip(c),email,5))return fail(c,429,'RATE_LIMITED','Too many registration attempts. Try again in 15 minutes.');
   const exists=await c.env.DB.prepare('SELECT id FROM user_profiles WHERE email=? COLLATE NOCASE LIMIT 1').bind(email).first();
   if(exists)return fail(c,409,'EMAIL_ALREADY_REGISTERED','An account with this email already exists. Sign in instead.');
   const uid=crypto.randomUUID(),iid=crypto.randomUUID(),hash=await hashPassword(b.password);
   await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO user_profiles(id,identity_subject,display_name,email,account_status,role) VALUES(?,?,?,?,'active','user')").bind(uid,'email:'+crypto.randomUUID(),name,email),
    c.env.DB.prepare("INSERT INTO auth_identities(id,user_id,provider,provider_subject) VALUES(?,?,'email',?)").bind(iid,uid,email),
    c.env.DB.prepare('INSERT INTO password_credentials(auth_identity_id,password_hash) VALUES(?,?)').bind(iid,hash)
   ]);
   const verificationSent = await sendEmailVerification(c, uid, email);
   const session=await createSession(c.env.DB,uid,{userAgent:c.req.header('User-Agent')??undefined,ipPrefix:ip(c)});
   c.header('Set-Cookie',sessionCookie(session.token,new URL(c.req.url).protocol==='https:'));
   return ok(c,{signedIn:true,verificationSent,message:verificationSent?'Your Kairo account is ready. Check your email to verify it.':'Your Kairo account is ready. Email verification could not be sent right now.',expiresAt:session.expiresAt},201);
  }catch(error){logAuthFailure(c,'account_registration_failed',error);return fail(c,503,'REGISTRATION_UNAVAILABLE','Could not complete registration. Please try again later.')}
 });
 app.post('/api/v1/auth/login',async(c:any)=>{
  if(!originOk(c))return fail(c,403,'ORIGIN_FORBIDDEN','This request origin is not allowed.');
  let b:any;try{b=await c.req.json()}catch{return fail(c,400,'VALIDATION_ERROR','Provide valid JSON.')}
  const email=emailOf(b.email);if(!email||typeof b.password!=='string'||enc.encode(b.password).length>1024)return fail(c,400,'VALIDATION_ERROR','Enter a valid email address and password.');
  try{
   if(!await permit(c.env.DB,'login',ip(c),email,8))return fail(c,429,'RATE_LIMITED','Too many sign-in attempts. Try again in 15 minutes.');
   const row=await c.env.DB.prepare(`SELECT p.id userId,p.account_status accountStatus,i.id identityId,pc.password_hash passwordHash
    FROM user_profiles p JOIN auth_identities i ON i.user_id=p.id AND i.provider='email'
    JOIN password_credentials pc ON pc.auth_identity_id=i.id WHERE p.email=? COLLATE NOCASE LIMIT 1`).bind(email)
    .first() as {userId:string;accountStatus:string;identityId:string;passwordHash:string}|null;
   if(!row||row.accountStatus!=='active'||!await verifyPassword(b.password,row.passwordHash))return fail(c,401,'INVALID_CREDENTIALS','Email or password is incorrect.');
   const session=await createSession(c.env.DB,row.userId,{userAgent:c.req.header('User-Agent')??undefined,ipPrefix:ip(c)});
   c.header('Set-Cookie',sessionCookie(session.token,new URL(c.req.url).protocol==='https:'));
   await c.env.DB.prepare('UPDATE auth_identities SET last_used_at=CURRENT_TIMESTAMP WHERE id=?').bind(row.identityId).run();
   return ok(c,{signedIn:true,expiresAt:session.expiresAt});
  }catch(error){logAuthFailure(c,'account_login_failed',error);return fail(c,503,'AUTH_UNAVAILABLE','Sign-in is temporarily unavailable. Please try again.')}
 });

 app.post('/api/v1/auth/email/verification/resend',async(c:any)=>{
  if(!originOk(c))return fail(c,403,'ORIGIN_FORBIDDEN','This request origin is not allowed.');
  const user=await findSessionUser(c.env.DB,c.req.header('Cookie')??null);
  if(!user)return fail(c,401,'AUTH_REQUIRED','Sign in to resend your verification email.');
  if(user.emailVerifiedAt)return ok(c,{sent:false,alreadyVerified:true});
  if(!user.email)return fail(c,400,'EMAIL_UNAVAILABLE','This account does not have an email address to verify.');
  try{
   if(!await permit(c.env.DB,'email-verification',ip(c),user.id,3))return fail(c,429,'RATE_LIMITED','Too many verification emails. Try again later.');
   const sent=await sendEmailVerification(c,user.id,user.email);
   if(!sent)return fail(c,503,'EMAIL_DELIVERY_UNAVAILABLE','Email verification is not configured or could not be sent. Try again later.');
   return ok(c,{sent:true});
  }catch(error){logAuthFailure(c,'email_verification_resend_failed',error);return fail(c,503,'EMAIL_DELIVERY_UNAVAILABLE','The verification email could not be sent. Try again later.');}
 });
 app.get('/api/v1/auth/email/verify',async(c:any)=>{
  const token=new URL(c.req.url).searchParams.get('token')??'';
  if(!/^[A-Za-z0-9_-]{43}$/.test(token))return verificationRedirect(c,'invalid');
  try{
   const now=Date.now();
   const tokenHash=await hashToken(token);
   const row = await c.env.DB.prepare(
    'SELECT id,user_id AS userId FROM email_verification_tokens WHERE token_hash=? AND consumed_at IS NULL AND expires_at>? LIMIT 1'
   ).bind(tokenHash, now).first() as { id: string; userId: string } | null;
   if(!row)return verificationRedirect(c,'invalid');
   const consumed=await c.env.DB.prepare(
    'UPDATE email_verification_tokens SET consumed_at=? WHERE id=? AND consumed_at IS NULL AND expires_at>?'
   ).bind(now,row.id,now).run();
   if(Number(consumed.meta?.changes??0)!==1)return verificationRedirect(c,'invalid');
   await c.env.DB.prepare(
    'UPDATE user_profiles SET email_verified_at=COALESCE(email_verified_at,CURRENT_TIMESTAMP) WHERE id=?'
   ).bind(row.userId).run();
   return verificationRedirect(c,'verified');
  }catch(error){logAuthFailure(c,'email_verification_failed',error);return verificationRedirect(c,'unavailable');}
 });

  registerGoogleAuthRoutes(app);
  registerYouTubeAuthRoutes(app);
}
