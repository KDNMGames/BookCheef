import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status=200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const env = (key: string) => Deno.env.get(key) || "";
const supabaseUrl = env("SUPABASE_URL");
const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
const anonKey = env("SUPABASE_ANON_KEY");
const admin = createClient(supabaseUrl, serviceKey);
const reviewerIds = env("COLLABORATION_REVIEWER_CHAT_IDS").split(",").map(x=>x.trim()).filter(Boolean);
const tokens = { author: env("TELEGRAM_AUTHOR_BOT_TOKEN"), moderator: env("TELEGRAM_MODERATOR_BOT_TOKEN") };
async function tg(bot: "author"|"moderator", method: string, body: Record<string,unknown>) {
  const token=tokens[bot]; if(!token) throw new Error("Missing Telegram bot token for "+bot);
  const res=await fetch("https://api.telegram.org/bot"+token+"/"+method,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data=await res.json(); if(!res.ok||!data.ok) throw new Error(data.description||"Telegram API error"); return data.result;
}
const trim=(v:unknown,n=1200)=>String(v??"").slice(0,n);
async function sendApplication(type:"author"|"moderator",id:string,userId:string) {
  if(!reviewerIds.length) throw new Error("COLLABORATION_REVIEWER_CHAT_IDS is not configured");
  const table=type==="author"?"author_applications":"moderator_applications";
  const {data,error}=await admin.from(table).select("*").eq("id",id).eq("user_id",userId).maybeSingle();
  if(error||!data) throw new Error("Application not found or not owned by caller");
  const bot=type;
  let reviewExportText='';
  if(type==='moderator'){
    const {data:reviews,error:reviewsError}=await admin.from('book_reviews').select('book_id,body,created_at').eq('user_id',userId).eq('is_automated',false).order('created_at');
    if(reviewsError) throw reviewsError;
    const ids=[...new Set((reviews||[]).map((r:any)=>r.book_id))];
    const {data:books,error:booksError}=ids.length?await admin.from('books').select('id,title').in('id',ids):{data:[],error:null};
    if(booksError) throw booksError;
    const titles=new Map((books||[]).map((b:any)=>[b.id,b.title]));
    reviewExportText=(reviews||[]).map((r:any)=>(titles.get(r.book_id)||'Книга')+' — '+r.body).join('\\n');
  }
  const text=type==="author"
    ? ["📝 НОВАЯ ЗАЯВКА АВТОРА","Имя: "+data.full_name,"Псевдоним: "+data.pen_name,"Email: "+data.email,"Жанры: "+(data.genres||[]).join(", "),"Опыт: "+trim(data.experience),"О себе: "+trim(data.about),"Пример текста: "+trim(data.sample_text),"Ссылки: "+trim(data.sample_links),"Контакты: "+trim(data.contacts),"User ID: "+data.user_id,"Application ID: "+data.id].join("\n\n")
    : ["🛡 НОВАЯ ЗАЯВКА МОДЕРАТОРА","Имя: "+data.full_name,"Telegram: @"+data.telegram_username,"Рабочая почта: "+data.work_email,"О себе: "+trim(data.about),"Отзывы и комментарии: "+data.reviews_count,"Прочитано книг: "+data.read_books_count,"Оценок: "+data.ratings_count,"User ID: "+data.user_id,"Application ID: "+data.id].join("\n\n");
  const keyboard={inline_keyboard:[[{text:"✅ Одобрить",callback_data:"approve_"+type+":"+id},{text:"❌ Отклонить",callback_data:"reject_"+type+":"+id}]]};
  for(const chatId of reviewerIds){
    await tg(bot,"sendMessage",{chat_id:chatId,text,reply_markup:keyboard});
    if(data.photo_url||data.profile_photo_url) await tg(bot,"sendPhoto",{chat_id:chatId,photo:data.photo_url||data.profile_photo_url,caption:"Фотография из анкеты"});
    if(type==="moderator"&&reviewExportText){
      const blob=new Blob([reviewExportText],{type:"text/plain;charset=utf-8"});
      const form=new FormData();form.append("chat_id",chatId);form.append("document",blob,"reviews-"+id+".txt");form.append("caption","Отзывы и комментарии заявителя");
      const res=await fetch("https://api.telegram.org/bot"+tokens.moderator+"/sendDocument",{method:"POST",body:form});
      const result=await res.json();if(!res.ok||!result.ok)throw new Error(result.description||"Не удалось отправить выгрузку отзывов");
    }
  }
  return {sent_to:reviewerIds.length};
}
async function handleWebhook(req:Request,bot:"author"|"moderator") {
  const secret=env("COLLABORATION_TELEGRAM_WEBHOOK_SECRET");
  if(!secret||req.headers.get("x-telegram-bot-api-secret-token")!==secret) return json({error:"unauthorized"},401);
  const update=await req.json();
  if(update.callback_query){
    const cb=update.callback_query,chatId=String(cb.message?.chat?.id||"");
    if(!reviewerIds.includes(chatId)){await tg(bot,"answerCallbackQuery",{callback_query_id:cb.id,text:"Нет доступа"});return json({ok:true});}
    const match=String(cb.data||"").match(/^(approve|reject)_(author|moderator):([0-9a-f-]{36})$/i);
    if(!match){await tg(bot,"answerCallbackQuery",{callback_query_id:cb.id,text:"Неизвестное действие"});return json({ok:true});}
    const [,action,type,id]=match as [string,string,string,string];
    if(type!==bot){await tg(bot,"answerCallbackQuery",{callback_query_id:cb.id,text:"Эта заявка относится к другому боту"});return json({ok:true});}
    if(action==="approve"){
      const table=type==="author"?"author_applications":"moderator_applications";
      const {error}=await admin.from(table).update({status:"approved",moderator_note:""}).eq("id",id);
      if(error) throw error;
      await tg(bot,"answerCallbackQuery",{callback_query_id:cb.id,text:"Заявка одобрена"});
      await tg(bot,"sendMessage",{chat_id:chatId,text:"Заявка одобрена. Роль назначена автоматически."});
    } else {
      await admin.from("collaboration_telegram_pending_actions").upsert({chat_id:Number(chatId),application_type:type,application_id:id,created_at:new Date().toISOString()});
      await tg(bot,"answerCallbackQuery",{callback_query_id:cb.id,text:"Ожидаю причину отказа"});
      await tg(bot,"sendMessage",{chat_id:chatId,text:"Напиши одним сообщением причину отказа. Она будет показана заявителю."});
    }
    return json({ok:true});
  }
  const msg=update.message;
  if(msg){
    const chatId=String(msg.chat?.id||"");
    if(!reviewerIds.includes(chatId)){await tg(bot,"sendMessage",{chat_id:chatId,text:"Этот бот предназначен только для уполномоченных проверяющих."});return json({ok:true});}
    const pending=await admin.from("collaboration_telegram_pending_actions").select("*").eq("chat_id",Number(chatId)).maybeSingle();
    if(pending.data&&msg.text&&!String(msg.text).startsWith("/")){
      const table=pending.data.application_type==="author"?"author_applications":"moderator_applications";
      const {error}=await admin.from(table).update({status:"rejected",moderator_note:trim(msg.text,2000)}).eq("id",pending.data.application_id);
      if(error) throw error;
      await admin.from("collaboration_telegram_pending_actions").delete().eq("chat_id",Number(chatId));
      await tg(bot,"sendMessage",{chat_id:chatId,text:"Заявка отклонена. Причина сохранена и будет показана пользователю."});
    } else if(String(msg.text||"").startsWith("/start")) {
      await tg(bot,"sendMessage",{chat_id:chatId,text:"Бот проверки ЛитоСферы подключён. Новые заявки будут приходить сюда с кнопками одобрения и отклонения."});
    }
  }
  return json({ok:true});
}
Deno.serve(async (req:Request) => {
  if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
  if(req.method!=="POST") return json({error:"method_not_allowed"},405);
  const botParam=new URL(req.url).searchParams.get("bot");
  if(botParam==="author"||botParam==="moderator"){
    try{return await handleWebhook(req,botParam);}catch(e){return json({error:e instanceof Error?e.message:"Webhook failed"},500);}
  }
  const auth=req.headers.get("Authorization")||"";
  const token=auth.replace(/^Bearer\s+/i,"");
  if(!token||!anonKey||!serviceKey) return json({error:"unauthorized"},401);
  const userClient=createClient(supabaseUrl,anonKey,{global:{headers:{Authorization:"Bearer "+token}}});
  const {data:{user},error}=await userClient.auth.getUser();
  if(error||!user) return json({error:"unauthorized"},401);
  try{
    const body=await req.json();
    if(body.type!=="author"&&body.type!=="moderator") return json({error:"invalid_type"},400);
    const result=await sendApplication(body.type, String(body.application_id||""), user.id);
    return json({ok:true,...result});
  }catch(e){return json({error:e instanceof Error?e.message:"Notification failed"},503);}
});
