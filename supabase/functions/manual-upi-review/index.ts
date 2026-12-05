import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const C={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type"};
const out=(x:unknown,s=200)=>new Response(JSON.stringify(x),{status:s,headers:{...C,"Content-Type":"application/json"}});
Deno.serve(async req=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:C});
  if(req.method!=="POST")return out({error:"method_not_allowed"},405);
  const h=req.headers.get("Authorization");
  if(!h?.startsWith("Bearer "))return out({error:"unauthorized"},401);
  const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,svc=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const uc=createClient(url,anon,{global:{headers:{Authorization:h}}}),db=createClient(url,svc);
  const {data:{user}}=await uc.auth.getUser();
  if(!user)return out({error:"unauthorized"},401);
  const {data:profile}=await db.from("user_profiles").select("role").eq("id",user.id).maybeSingle();
  if(!["admin","super_admin","operations_admin","finance_admin"].includes(String(profile?.role||"").toLowerCase()))return out({error:"admin_required"},403);
  const b=await req.json().catch(()=>null) as Record<string,any>|null;
  const id=String(b?.transaction_id||""),decision=String(b?.decision||""),note=String(b?.note||"").slice(0,500);
  if(!id||!["approve","reject"].includes(decision))return out({error:"transaction_and_decision_required"},400);
  const {data:tx,error:txError}=await db.from("payment_transactions").select("*").eq("id",id).eq("provider","manual_upi").maybeSingle();
  if(txError)return out({error:"transaction_lookup_failed"},500);
  if(!tx)return out({error:"manual_upi_transaction_not_found"},404);
  if(tx.status!=="review")return out({error:tx.status==="captured"?"already_captured":"payment_not_in_review"},409);
  if(!tx.metadata?.manual_upi?.submitted_at)return out({error:"payment_not_submitted_by_customer"},409);
  const {data:bk,error:bkError}=await db.from("bookings").select("*").eq("id",tx.booking_id).maybeSingle();
  if(bkError)return out({error:"booking_lookup_failed"},500);
  if(!bk)return out({error:"booking_not_found"},404);
  if(Number(tx.amount)!==Number(bk.total_amount))return out({error:"amount_mismatch"},409);
  const now=new Date().toISOString();
  if(decision==="approve"){
    const capture=await db.rpc("bap_admin_capture_manual_upi",{p_transaction_id:id,p_booking_id:bk.id,p_admin_id:user.id,p_note:note});
    if(capture.error||capture.data!==true)return out({error:capture.error?.message||"atomic_payment_capture_failed"},409);
    const customerNotice=await db.from("notifications").insert({user_id:bk.customer_id,type:"payment_captured",title:"Payment verified",body:"Your UPI payment has been verified. Your booking is now sent to the partner.",booking_id:bk.id,data:{booking_id:bk.id},priority:"high"});
    if(customerNotice.error)console.error("Manual UPI customer notification failed",customerNotice.error);
    const {data:partner,error:partnerError}=await db.from("partners").select("user_id").eq("id",bk.partner_id).maybeSingle();
    if(partnerError)console.error("Manual UPI partner lookup failed",partnerError);
    else if(partner?.user_id){
      const partnerNotice=await db.from("notifications").insert({user_id:partner.user_id,type:"booking_request_paid",title:"Paid booking request",body:"Customer payment has been verified. You can now respond to the booking.",booking_id:bk.id,data:{booking_id:bk.id},priority:"high"});
      if(partnerNotice.error)console.error("Manual UPI partner notification failed",partnerNotice.error);
    }
  }else{
    const upd=await db.from("payment_transactions").update({status:"failed",metadata:{...(tx.metadata||{}),manual_upi:{...tx.metadata.manual_upi,rejected_by:user.id,rejected_at:now,admin_note:note}},updated_at:now}).eq("id",id).eq("status","review").select("id").maybeSingle();
    if(upd.error||!upd.data)return out({error:"transaction_update_failed"},500);
    const notice=await db.from("notifications").insert({user_id:bk.customer_id,type:"payment_not_verified",title:"Payment could not be verified",body:"We could not confirm the payment in the bank account. Please contact support if you believe this is an error.",booking_id:bk.id,data:{booking_id:bk.id},priority:"high"});
    if(notice.error)console.error("Manual UPI rejection notification failed",notice.error);
  }
  const audit=await db.from("audit_logs").insert({actor_user_id:user.id,action:decision==="approve"?"payment.manual_upi_approved":"payment.manual_upi_rejected",entity_type:"payment_transaction",entity_id:id,reason:note||"Manual UPI bank verification",after_data:{booking_id:bk.id,decision}});
  if(audit.error)console.error("Manual UPI audit log insert failed",audit.error);
  return out({ok:true,decision,booking_id:bk.id,payment_status:decision==="approve"?"held":"pending"});
});
