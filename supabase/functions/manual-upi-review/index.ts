import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const C={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type"};
const out=(x:unknown,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{...C,"Content-Type":"application/json"}});
Deno.serve(async req=>{if(req.method==="OPTIONS")return new Response("ok",{headers:C});if(req.method!=="POST")return out({error:"method_not_allowed"},405);
const h=req.headers.get("Authorization");if(!h?.startsWith("Bearer "))return out({error:"unauthorized"},401);
const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,svc=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const uc=createClient(url,anon,{global:{headers:{Authorization:h}}}),db=createClient(url,svc);
const {data:{user}}=await uc.auth.getUser();if(!user)return out({error:"unauthorized"},401);
const {data:profile}=await db.from("user_profiles").select("role").eq("id",user.id).maybeSingle();
if(!["admin","super_admin","operations_admin","finance_admin"].includes(String(profile?.role||"").toLowerCase()))return out({error:"admin_required"},403);
const b=await req.json().catch(()=>null) as Record<string,any>|null;const id=String(b?.transaction_id||""),decision=String(b?.decision||""),note=String(b?.note||"").slice(0,500);
if(!id||!["approve","reject"].includes(decision))return out({error:"transaction_and_decision_required"},400);
const {data:tx}=await db.from("payment_transactions").select("*").eq("id",id).eq("provider","manual_upi").maybeSingle();
if(!tx)return out({error:"manual_upi_transaction_not_found"},404);if(tx.status==="captured")return out({error:"already_captured"},409);
const submittedAt=tx.metadata?.manual_upi?.submitted_at;if(!submittedAt)return out({error:"payment_not_submitted_by_customer"},409);
const {data:bk}=await db.from("bookings").select("*").eq("id",tx.booking_id).maybeSingle();if(!bk)return out({error:"booking_not_found"},404);
if(Number(tx.amount)!==Number(bk.total_amount))return out({error:"amount_mismatch"},409);
const now=new Date().toISOString();
if(decision==="approve"){
const upd=await db.from("payment_transactions").update({status:"captured",provider_reference:null,provider_payment_id:null,metadata:{...(tx.metadata||{}),manual_upi:{...tx.metadata.manual_upi,verified_by:user.id,verified_at:now,admin_note:note}},updated_at:now}).eq("id",id).eq("status","review").select("id").maybeSingle();
if(upd.error||!upd.data)return out({error:"transaction_update_failed"},500);
const bu=await db.from("bookings").update({payment_status:"held",updated_at:now}).eq("id",bk.id).eq("payment_status","pending").select("id").maybeSingle();
if(bu.error||!bu.data)return out({error:"booking_payment_update_failed"},500);
await db.from("financial_ledger").insert({booking_id:bk.id,user_id:bk.customer_id,entry_type:"booking_payment_captured",direction:"debit",amount:Number(tx.amount),currency:"INR",status:"held",provider:"manual_upi",provider_reference:null,metadata:{transaction_id:id,verified_by:user.id}});
await db.from("notifications").insert({user_id:bk.customer_id,type:"payment_captured",title:"Payment verified",body:"Your UPI payment has been verified. Your booking is now sent to the partner.",booking_id:bk.id,data:{booking_id:bk.id},priority:"high"});
await db.from("notifications").insert({user_id:(await db.from("partners").select("user_id").eq("id",bk.partner_id).maybeSingle()).data?.user_id,type:"booking_request_paid",title:"Paid booking request",body:"Customer payment has been verified. You can now respond to the booking.",booking_id:bk.id,data:{booking_id:bk.id},priority:"high"});
}else{
const upd=await db.from("payment_transactions").update({status:"failed",metadata:{...(tx.metadata||{}),manual_upi:{...tx.metadata.manual_upi,rejected_by:user.id,rejected_at:now,admin_note:note}},updated_at:now}).eq("id",id).eq("status","review").select("id").maybeSingle();
if(upd.error||!upd.data)return out({error:"transaction_update_failed"},500);
await db.from("notifications").insert({user_id:bk.customer_id,type:"payment_not_verified",title:"Payment could not be verified",body:"We could not confirm the payment in the bank account. Please contact support if you believe this is an error.",booking_id:bk.id,data:{booking_id:bk.id},priority:"high"});
}
await db.from("audit_logs").insert({actor_user_id:user.id,action:decision==="approve"?"payment.manual_upi_approved":"payment.manual_upi_rejected",entity_type:"payment_transaction",entity_id:id,reason:note||"Manual UPI bank verification",after_data:{booking_id:bk.id,decision}});
return out({ok:true,decision,booking_id:bk.id,payment_status:decision==="approve"?"held":"pending"});
});