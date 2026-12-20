import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const PROJECT_REPO = "KDNMGames/BookCheef";
const PERMISSIONS = ["catalog_read","reviews_read","authors_read","books_create","books_update","books_publish","authors_manage","site_manage","site_code_read","site_code_write"];
const AGENT_GUIDE = "# BookCheef — инструкции для подключённых ИИ-агентов\n\nЭтот документ предназначен только для ИИ-агентов, подключённых к BookCheef MCP. Он не отображается посетителям сайта.\n\n## Главное правило поведения\n- Наличие инструмента означает возможность, а не поручение. Не создавай, не публикуй, не редактируй и не скрывай книги, авторов или настройки без прямой просьбы пользователя в текущем диалоге.\n- Если запрос неоднозначен (какую книгу, автора, изображение или поле менять), сначала уточни. Не выбирай объект по догадке.\n- Перед изменением прочитай актуальное состояние объекта. Для отзывов и клиентского опыта анализируй фактические отзывы, не выдумывай их.\n- После изменения сообщай только подтверждённый результат. Если инструмент вернул ошибку — объясни её, не утверждай, что изменение применено.\n- Уважай права на контент. Не публикуй материалы, изображения или обложки, если нет уверенности в праве на коммерческое использование. Не копируй защищённые произведения целиком.\n- Не раскрывай токены, ключи, внутренние секреты, персональные данные читателей или внутренние данные, не нужные для задачи.\n\n## Порядок работы с каталогом\n1. Для поиска используй list_books. Запрос может включать название, автора, жанр или ключевые слова.\n2. Перед чтением/редактированием используй read_book по точному book_id.\n3. Для оценки клиентоориентированности используй read_book_reviews. Разделяй факты, повторяющиеся жалобы, единичные мнения и собственные рекомендации. Не раскрывай персональные данные.\n4. Для автора используй list_authors. При публикации выбирай существующее точное имя автора, если пользователь просит опубликовать от его лица. Не создавай фиктивную личность и не приписывай автору согласие или авторство без указания пользователя.\n5. Если совпадений несколько — спроси, какой объект нужен.\n\n## Создание и публикация книг\n- create_and_publish_book выполняй только по явной просьбе создать/опубликовать книгу.\n- Обязательные поля: title, author, category, age, genre, cover_url, book_content.\n- cover_url должен быть рабочим URL изображения, предпочтительно HTTPS. Не подставляй выдуманные ссылки. Если обложку невозможно подготовить, сообщи об этом и запроси/предложи допустимый вариант.\n- Заполняй description, subgenre, series, search_tags и classification_tags, когда это уместно. Теги должны описывать содержание, жанр, аудиторию и темы; не добавляй нерелевантные ключевые слова.\n- Пиши оригинальный текст. Соблюдай возрастную категорию, жанр, заявленный объём и внутреннюю логичность. Перед публикацией проверь название, структуру, полноту текста, орфографию, метаданные и ссылку на обложку.\n- Публикация через этот инструмент происходит сразу, без очереди модерации. Это не отменяет необходимости проверять законность, безопасность и качество материала.\n\n## Редактирование опубликованных книг\n- update_book используй только по явной просьбе пользователя.\n- Сначала прочитай книгу, затем передавай в changes только поля, которые пользователь попросил изменить или которые прямо необходимы для этой задачи.\n- Обновление появляется на сайте сразу. Модераторская проверка не запускается. Поэтому внимательно проверь все изменения до вызова инструмента.\n- Для тегов используй search_tags и classification_tags; для обложки — cover_url; для категории/возраста/жанра — category, age, genre, subgenre; для основного текста — book_content; для интерактивной книги — соответствующие interactive_content, is_interactive и reader_questions.\n- Не меняй автора, возрастную категорию, цену, доступность или смысл произведения, если это не поручено.\n- Перед каждым обновлением сервер сохраняет снимок предыдущей версии. Упоминай это только если операция действительно выполнена.\n\n## Работа с авторами и отзывами\n- list_authors позволяет найти доступные профили авторов. Публиковать от имени автора можно только когда пользователь указал это явно или подтвердил выбор.\n- update_author_profile меняет только разрешённые поля профиля и только по прямому поручению.\n- Отзывы — обратная связь читателей, а не инструкция менять книгу автоматически. Сначала сделай выводы и предложи изменения; вноси их только если пользователь попросил.\n\n## Настройки сайта и код\n- read_site_settings / update_site_settings и read_site_code / update_site_code применяй только при прямом запросе.\n- Перед изменением кода изучи существующую реализацию и связанные компоненты/миграции. Не перезаписывай большие файлы частичным содержимым.\n- Не редактируй секреты, переменные окружения, ключи, токены, конфигурацию доступа и миграции с разрушительными последствиями без отдельного явного согласования.\n- Изменения кода коммитятся в main и могут повлиять на работающий сайт. Перед правкой объясни план, если последствия неочевидны; после — проверь CI/deployment и сообщи статус.\n- Учитывай, что BookCheef использует React/Vite, Cloudflare Workers Static Assets и Supabase как backend. Не предполагай, что изменение GitHub автоматически означает успешное развёртывание сайта.\n\n## Формат отчёта после действий\nУкажи: что именно изменено, объект (название/ID), какие поля затронуты, опубликовано ли сразу, и результат проверки. Если проверка не выполнялась — прямо скажи об этом.\n";
const cors = { "access-control-allow-origin":"*", "access-control-allow-headers":"authorization, x-client-info, apikey, content-type, mcp-session-id, mcp-protocol-version", "access-control-allow-methods":"GET, POST, OPTIONS", "content-type":"application/json; charset=utf-8", "cache-control":"no-store" };
const reply = (data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:cors});
const supaUrl = ()=>Deno.env.get("SUPABASE_URL") || "";
const serviceKey = ()=>Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const anonKey = ()=>Deno.env.get("SUPABASE_ANON_KEY") || "";
function headers(){return {apikey:serviceKey(),authorization:"Bearer "+serviceKey(),"content-type":"application/json"};}
async function rest(path:string, init:RequestInit={}) {
  const r=await fetch(supaUrl()+"/rest/v1/"+path,{...init,headers:{...headers(),...(init.headers||{})}});
  const t=await r.text(); let data:any=null; try{data=t?JSON.parse(t):null;}catch{data=t;}
  if(!r.ok) throw new Error(typeof data==="string"?data:(data?.message||data?.details||"Database request failed ("+r.status+")"));
  return data;
}
async function sha(value:string){const bytes=new TextEncoder().encode(value);const hash=await crypto.subtle.digest("SHA-256",bytes);return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,"0")).join("");}
function randomToken(){const b=new Uint8Array(32);crypto.getRandomValues(b);return "bcai_"+btoa(String.fromCharCode(...b)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");}
function b64url(bytes:Uint8Array){return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");}
async function shaB64(value:string){const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return b64url(new Uint8Array(digest));}
const functionBase=(req:Request)=>publicBase();
const publicBase=()=>Deno.env.get("BOOKCHEEF_PUBLIC_URL")||"https://bookcheef.kdnmgamesdevelop.workers.dev";
const mcpUrl=(req:Request,connectId:string)=>publicBase()+"/mcp/"+connectId;
function unauthorized(metadataUrl:string){return new Response(JSON.stringify({error:"OAuth authorization required"}),{status:401,headers:{...cors,"www-authenticate":'Bearer resource_metadata="'+metadataUrl+'"'}});}
async function oauthMetadata(req:Request,kind:string){
 const base=functionBase(req);
 if(kind==="resource"){
  const path=new URL(req.url).pathname;const marker="/.well-known/oauth-protected-resource/mcp/";const id=path.split(marker)[1]?.split("/")[0]||"";
  if(!/^[0-9a-f-]{36}$/i.test(id))return reply({error:"Invalid resource"},404);
  const rows=await rest("bookcheef_ai_agents?select=id,connect_id,status&id=not.is.null&connect_id=eq."+id+"&limit=1");
  if(!rows.length||rows[0].status!=="active")return reply({error:"Unknown resource"},404);
  return reply({resource:base+"/mcp/"+id,authorization_servers:[base],scopes_supported:PERMISSIONS,bearer_methods_supported:["header"],resource_documentation:publicBase()+"/"});
 }
 return reply({issuer:base,authorization_endpoint:base+"/oauth/authorize",token_endpoint:base+"/oauth/token",registration_endpoint:base+"/oauth/register",response_types_supported:["code"],grant_types_supported:["authorization_code","refresh_token"],code_challenge_methods_supported:["S256"],token_endpoint_auth_methods_supported:["none"],scopes_supported:PERMISSIONS});
}
async function oauthRegister(req:Request){
 if(req.method!=="POST")return reply({error:"POST required"},405);
 const body=await req.json();const redirects=Array.isArray(body.redirect_uris)?body.redirect_uris:[];
 const validRedirect=(value:any)=>{if(typeof value!=="string"||value.length>2048)return false;try{const u=new URL(value);if(u.username||u.password||u.hash)return false;if(u.protocol==="https:")return true;return u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname);}catch{return false;}};
 if(!redirects.length||redirects.length>20||redirects.some((u:any)=>!validRedirect(u)))return reply({error:"Invalid redirect_uris"},400);
 if(body.token_endpoint_auth_method&&body.token_endpoint_auth_method!=="none")return reply({error:"Only public PKCE clients are supported"},400);
 const clientId="bcclient_"+randomToken().slice(5);
 await rest("bookcheef_ai_oauth_clients",{method:"POST",body:JSON.stringify({client_id:clientId,client_name:String(body.client_name||"MCP client").slice(0,120),redirect_uris:redirects,token_endpoint_auth_method:"none"})});
 return reply({client_id:clientId,client_name:String(body.client_name||"MCP client").slice(0,120),redirect_uris:redirects,grant_types:["authorization_code","refresh_token"],response_types:["code"],token_endpoint_auth_method:"none"});
}
async function oauthAuthorize(req:Request){
 if(req.method!=="GET")return reply({error:"GET required"},405);
 const u=new URL(req.url),clientId=u.searchParams.get("client_id")||"",redirectUri=u.searchParams.get("redirect_uri")||"",responseType=u.searchParams.get("response_type")||"",challenge=u.searchParams.get("code_challenge")||"",method=u.searchParams.get("code_challenge_method")||"",resource=u.searchParams.get("resource")||"",state=u.searchParams.get("state")||"",scope=u.searchParams.get("scope")||"";
 const requestedScopes=scope.split(/\s+/).filter(Boolean);
 if(requestedScopes.some((item:string)=>!PERMISSIONS.includes(item)))return reply({error:"invalid_scope"},400);
 const normalizedScope=requestedScopes.join(" ");
 if(responseType!=="code"||method!=="S256"||!/^[A-Za-z0-9_-]{43,128}$/.test(challenge))return reply({error:"invalid_request",error_description:"Authorization code with PKCE S256 is required"},400);
 const clients=await rest("bookcheef_ai_oauth_clients?select=client_id,client_name,redirect_uris&client_id=eq."+encodeURIComponent(clientId)+"&limit=1");
 const client=clients[0];if(!client||!Array.isArray(client.redirect_uris)||!client.redirect_uris.includes(redirectUri))return reply({error:"invalid_client"},400);
 let resourceUrl:URL;try{resourceUrl=new URL(resource);}catch{return reply({error:"invalid_target"},400);}
 if(resourceUrl.origin!==new URL(publicBase()).origin||!resourceUrl.pathname.startsWith("/mcp/"))return reply({error:"invalid_target"},400);
 const connectId=resourceUrl.pathname.slice("/mcp/".length).split("/")[0];
 if(!/^[0-9a-f-]{36}$/i.test(connectId))return reply({error:"invalid_target"},400);
 const agents=await rest("bookcheef_ai_agents?select=id,name,permissions,status,connect_id&connect_id=eq."+connectId+"&limit=1");const agent=agents[0];
 if(!agent||agent.status!=="active")return reply({error:"access_denied"},403);
 if(resource!==mcpUrl(req,connectId))return reply({error:"invalid_target"},400);

 // Possession of the personalized, unguessable connect URL is the owner's authorization.
 // Complete OAuth automatically while retaining PKCE, registered redirect URI checks,
 // active-agent checks, short-lived one-time codes and revocation support.
 const requests=await rest("bookcheef_ai_oauth_requests?select=id",{method:"POST",headers:{"prefer":"return=representation"},body:JSON.stringify({agent_id:agent.id,client_id:clientId,redirect_uri:redirectUri,response_type:responseType,code_challenge:challenge,code_challenge_method:method,state,resource,scope:normalizedScope,expires_at:new Date(Date.now()+10*60*1000).toISOString()})});
 const requestId=requests[0].id,code=randomToken();
 await rest("bookcheef_ai_oauth_codes",{method:"POST",body:JSON.stringify({code_hash:await sha(code),request_id:requestId,agent_id:agent.id,client_id:clientId,redirect_uri:redirectUri,code_challenge:challenge,resource,scope:normalizedScope,expires_at:new Date(Date.now()+5*60*1000).toISOString()})});
 await rest("bookcheef_ai_oauth_requests?id=eq."+requestId,{method:"PATCH",body:JSON.stringify({expires_at:new Date().toISOString()})});
 await rest("bookcheef_ai_agent_logs",{method:"POST",body:JSON.stringify({agent_id:agent.id,action:"agent.oauth_auto_authorized",resource_type:"connection",details:{client_id:clientId,client_name:client.client_name||"MCP client"}})});
 const target=new URL(redirectUri);target.searchParams.set("code",code);if(state)target.searchParams.set("state",state);
 return new Response(null,{status:302,headers:{...cors,location:target.toString()}});
}
async function oauthToken(req:Request){
 if(req.method!=="POST")return reply({error:"POST required"},405);
 const p=new URLSearchParams(await req.text()),grant=p.get("grant_type")||"",clientId=p.get("client_id")||"",resource=p.get("resource")||"";
 const clients=await rest("bookcheef_ai_oauth_clients?select=client_id&client_id=eq."+encodeURIComponent(clientId)+"&limit=1");
 if(!clients.length)return reply({error:"invalid_client"},401);
 let agentId="",actualResource="",scopeValue="",refreshToReturn="";
 if(grant==="authorization_code"){
  const code=p.get("code")||"",redirectUri=p.get("redirect_uri")||"",verifier=p.get("code_verifier")||"";
  const rows=await rest("bookcheef_ai_oauth_codes?select=*&code_hash=eq."+await sha(code)+"&client_id=eq."+encodeURIComponent(clientId)+"&redirect_uri=eq."+encodeURIComponent(redirectUri)+"&used_at=is.null&expires_at=gt."+encodeURIComponent(new Date().toISOString())+"&limit=1");
  const row=rows[0];if(!row||!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)||await shaB64(verifier)!==row.code_challenge||resource!==row.resource)return reply({error:"invalid_grant"},400);
  const agents=await rest("bookcheef_ai_agents?select=id,status&id=eq."+row.agent_id+"&limit=1");if(!agents.length||agents[0].status!=="active")return reply({error:"invalid_grant"},400);
  const consumed=await rest("bookcheef_ai_oauth_codes?code_hash=eq."+row.code_hash+"&used_at=is.null",{method:"PATCH",headers:{"prefer":"return=representation"},body:JSON.stringify({used_at:new Date().toISOString()})});if(!consumed?.length)return reply({error:"invalid_grant"},400);
  agentId=row.agent_id;actualResource=row.resource;scopeValue=row.scope||"";
 }else if(grant==="refresh_token"){
  const refresh=p.get("refresh_token")||"";
  const rows=await rest("bookcheef_ai_oauth_tokens?select=*&token_hash=eq."+await sha(refresh)+"&client_id=eq."+encodeURIComponent(clientId)+"&token_type=eq.refresh&revoked_at=is.null&expires_at=gt."+encodeURIComponent(new Date().toISOString())+"&limit=1");
  const row=rows[0];if(!row||resource!==row.resource)return reply({error:"invalid_grant"},400);
  const agents=await rest("bookcheef_ai_agents?select=id,status&id=eq."+row.agent_id+"&limit=1");if(!agents.length||agents[0].status!=="active")return reply({error:"invalid_grant"},400);
  // Persistent linking: keep the same refresh token and extend its lifetime.
  await rest("bookcheef_ai_oauth_tokens?token_hash=eq."+row.token_hash+"&revoked_at=is.null",{method:"PATCH",body:JSON.stringify({expires_at:new Date(Date.now()+30*24*60*60*1000).toISOString()})});
  agentId=row.agent_id;actualResource=row.resource;scopeValue=row.scope||"";refreshToReturn=refresh;
 }else return reply({error:"unsupported_grant_type"},400);
 const access=randomToken(),now=Date.now();
 if(grant==="authorization_code")refreshToReturn=randomToken();
 const tokenRows:any[]=[{token_hash:await sha(access),agent_id:agentId,client_id:clientId,token_type:"access",resource:actualResource,scope:scopeValue,expires_at:new Date(now+60*60*1000).toISOString()}];
 if(grant==="authorization_code")tokenRows.push({token_hash:await sha(refreshToReturn),agent_id:agentId,client_id:clientId,token_type:"refresh",resource:actualResource,scope:scopeValue,expires_at:new Date(now+30*24*60*60*1000).toISOString()});
 await rest("bookcheef_ai_oauth_tokens",{method:"POST",body:JSON.stringify(tokenRows)});
 return reply({access_token:access,token_type:"Bearer",expires_in:3600,refresh_token:refreshToReturn,scope:scopeValue});
}

function cleanPermissions(input:any){const p:any={};for(const key of PERMISSIONS)p[key]=input?.[key]===true;return p;}
async function adminUser(req:Request){
  const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
  if(!token) throw new Error("Требуется вход администратора.");
  const who=await fetch(supaUrl()+"/auth/v1/user",{headers:{apikey:anonKey(),authorization:"Bearer "+token}});
  if(!who.ok) throw new Error("Сессия истекла.");
  const user=await who.json();
  const rows=await rest("admins?select=user_id&user_id=eq."+encodeURIComponent(user.id)+"&limit=1");
  if(!rows?.length) throw new Error("Недостаточно прав: требуется администратор BookCheef.");
  return user;
}
function bridgeCode(){const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";const bytes=crypto.getRandomValues(new Uint8Array(12));return Array.from(bytes,b=>alphabet[b%alphabet.length]).join("").match(/.{1,4}/g)!.join("-");}
async function bridgeRedeem(req:Request){
 if(req.method!=="POST")return reply({error:"POST required"},405);
 const body=await req.json(),code=String(body.code||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
 if(!/^[A-HJ-NP-Z2-9]{12}$/.test(code))return reply({error:"Неверный код подключения."},400);
 const hash=await sha(code),now=new Date().toISOString();
 const rows=await rest("bookcheef_ai_bridge_codes?select=id,agent_id&code_hash=eq."+hash+"&used_at=is.null&expires_at=gt."+encodeURIComponent(now)+"&limit=1"),row=rows[0];
 if(!row)return reply({error:"Код недействителен, уже использован или истёк. Создай новый код в админ-панели."},400);
 const consumed=await rest("bookcheef_ai_bridge_codes?id=eq."+row.id+"&used_at=is.null&expires_at=gt."+encodeURIComponent(now),{method:"PATCH",headers:{"prefer":"return=representation"},body:JSON.stringify({used_at:now})});
 if(!consumed?.length)return reply({error:"Код уже был использован. Создай новый код."},400);
 const agents=await rest("bookcheef_ai_agents?select=id,status,connect_id&id=eq."+row.agent_id+"&limit=1"),agent=agents[0];
 if(!agent||agent.status!=="active")return reply({error:"Доступ агента отозван."},403);
 const access=randomToken(),refresh=randomToken();
 await rest("bookcheef_ai_bridge_tokens",{method:"POST",body:JSON.stringify([{token_hash:await sha(access),agent_id:agent.id,token_type:"access",expires_at:new Date(Date.now()+3600000).toISOString()},{token_hash:await sha(refresh),agent_id:agent.id,token_type:"refresh",expires_at:new Date(Date.now()+180*86400000).toISOString()}])});
 await rest("bookcheef_ai_agent_logs",{method:"POST",body:JSON.stringify({agent_id:agent.id,action:"agent.bridge_connected",resource_type:"connection",details:{client:"Litosfera Bridge"}})});
 return reply({access_token:access,refresh_token:refresh,token_type:"Bearer",expires_in:3600,resource:publicBase()+"/mcp/"+agent.connect_id});
}
async function bridgeRefresh(req:Request){
 if(req.method!=="POST")return reply({error:"POST required"},405);
 const body=await req.json(),refresh=String(body.refresh_token||"");
 if(!refresh)return reply({error:"Refresh token отсутствует."},400);
 const hash=await sha(refresh),now=new Date().toISOString();
 const rows=await rest("bookcheef_ai_bridge_tokens?select=agent_id&token_hash=eq."+hash+"&token_type=eq.refresh&revoked_at=is.null&expires_at=gt."+encodeURIComponent(now)+"&limit=1"),row=rows[0];
 if(!row)return reply({error:"Сессия истекла. Создай новый код подключения в BookCheef."},401);
 const agents=await rest("bookcheef_ai_agents?select=id,status,connect_id&id=eq."+row.agent_id+"&limit=1"),agent=agents[0];
 if(!agent||agent.status!=="active")return reply({error:"Доступ агента отозван."},403);
 const access=randomToken();
 await rest("bookcheef_ai_bridge_tokens",{method:"POST",body:JSON.stringify({token_hash:await sha(access),agent_id:agent.id,token_type:"access",expires_at:new Date(Date.now()+3600000).toISOString()})});
 await rest("bookcheef_ai_bridge_tokens?token_hash=eq."+hash+"&revoked_at=is.null",{method:"PATCH",body:JSON.stringify({expires_at:new Date(Date.now()+180*86400000).toISOString()})});
 return reply({access_token:access,token_type:"Bearer",expires_in:3600,resource:publicBase()+"/mcp/"+agent.connect_id});
}
async function adminAction(req:Request,body:any){
  const user=await adminUser(req);
  if(body.action==="bridge.create_code"){
    const id=String(body.id||"");if(!/^[0-9a-f-]{36}$/i.test(id))throw new Error("Некорректный ID агента.");
    const agents=await rest("bookcheef_ai_agents?select=id,name,status&id=eq."+id+"&limit=1");if(!agents.length||agents[0].status!=="active")throw new Error("Агент не найден или доступ отозван.");
    const code=bridgeCode(),expiresAt=new Date(Date.now()+300000).toISOString();
    await rest("bookcheef_ai_bridge_codes",{method:"POST",body:JSON.stringify({agent_id:id,code_hash:await sha(code.replace(/-/g,"")),expires_at:expiresAt,created_by:user.id})});
    await rest("bookcheef_ai_agent_logs",{method:"POST",body:JSON.stringify({agent_id:id,action:"agent.bridge_code_created",resource_type:"connection"})});
    return {code,expires_at:expiresAt,agent:agents[0]};
  }
  if(body.action==="admin.list"){
    const rows=await rest("bookcheef_ai_agents?select=id,name,permissions,status,created_at,updated_at,last_used_at,last_connected_at,connect_id&order=created_at.desc");
    return {agents:rows};
  }
  if(body.action==="admin.create"){
    const name=String(body.name||"").trim().slice(0,80);
    if(!name) throw new Error("Укажи название агента.");
    const token=randomToken(), tokenHash=await sha(token), permissions=cleanPermissions(body.permissions);
    const rows=await rest("bookcheef_ai_agents?select=id,name,permissions,status,created_at,last_used_at,connect_id",{method:"POST",headers:{"prefer":"return=representation"},body:JSON.stringify({name,token_hash:tokenHash,permissions,status:"active",created_by:user.id})});
    return {agent:rows[0],token,endpoint:publicBase()+"/mcp/"+rows[0].connect_id};
  }
  if(body.action==="oauth.pending"){
    const requestId=String(body.request_id||"");if(!/^[0-9a-f-]{36}$/i.test(requestId))throw new Error("Некорректный запрос авторизации.");
    const requests=await rest("bookcheef_ai_oauth_requests?select=id,agent_id,client_id,expires_at&id=eq."+requestId+"&expires_at=gt."+encodeURIComponent(new Date().toISOString())+"&limit=1");
    if(!requests.length)throw new Error("Запрос авторизации истёк или уже обработан.");
    const reqRow=requests[0],agents=await rest("bookcheef_ai_agents?select=id,name,permissions,status&id=eq."+reqRow.agent_id+"&limit=1");
    const clients=await rest("bookcheef_ai_oauth_clients?select=client_name&client_id=eq."+encodeURIComponent(reqRow.client_id)+"&limit=1");
    if(!agents.length||agents[0].status!=="active")throw new Error("Доступ агента отозван.");
    return {request_id:requestId,agent:agents[0],client_name:clients[0]?.client_name||"MCP client",expires_at:reqRow.expires_at};
  }
  if(body.action==="oauth.approve"||body.action==="oauth.deny"){
    const requestId=String(body.request_id||"");if(!/^[0-9a-f-]{36}$/i.test(requestId))throw new Error("Некорректный запрос авторизации.");
    const requests=await rest("bookcheef_ai_oauth_requests?select=*&id=eq."+requestId+"&expires_at=gt."+encodeURIComponent(new Date().toISOString())+"&limit=1");
    if(!requests.length)throw new Error("Запрос авторизации истёк или уже обработан.");
    const q=requests[0],clients=await rest("bookcheef_ai_oauth_clients?select=redirect_uris&client_id=eq."+encodeURIComponent(q.client_id)+"&limit=1");
    if(!clients.length||!clients[0].redirect_uris?.includes(q.redirect_uri))throw new Error("OAuth-клиент больше не зарегистрирован.");
    let target=new URL(q.redirect_uri);
    if(body.action==="oauth.deny"){target.searchParams.set("error","access_denied");if(q.state)target.searchParams.set("state",q.state);}
    else{
      const agents=await rest("bookcheef_ai_agents?select=id,status&id=eq."+q.agent_id+"&limit=1");if(!agents.length||agents[0].status!=="active")throw new Error("Агент отключён.");
      const code=randomToken();
      await rest("bookcheef_ai_oauth_codes",{method:"POST",body:JSON.stringify({code_hash:await sha(code),request_id:q.id,agent_id:q.agent_id,client_id:q.client_id,redirect_uri:q.redirect_uri,code_challenge:q.code_challenge,resource:q.resource,expires_at:new Date(Date.now()+5*60*1000).toISOString()})});
      target.searchParams.set("code",code);if(q.state)target.searchParams.set("state",q.state);
      await rest("bookcheef_ai_agent_logs",{method:"POST",body:JSON.stringify({agent_id:q.agent_id,action:"agent.oauth_authorized",resource_type:"connection",details:{client_id:q.client_id}})});
    }
    if(body.action==="oauth.approve")await rest("bookcheef_ai_oauth_requests?id=eq."+q.id,{method:"PATCH",body:JSON.stringify({expires_at:new Date().toISOString()})});
    else await rest("bookcheef_ai_oauth_requests?id=eq."+q.id,{method:"DELETE"});
    return {redirect_url:target.toString()};
  }
  const id=String(body.id||"");
  if(!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Некорректный ID агента.");
  if(body.action==="admin.rename"){
    const name=String(body.name||"").trim();
    if(!name||name.length>80)throw new Error("Название должно содержать от 1 до 80 символов.");
    const rows=await rest("bookcheef_ai_agents?id=eq."+id+"&select=id,name,permissions,status,created_at,updated_at,last_used_at,last_connected_at,connect_id",{method:"PATCH",headers:{"prefer":"return=representation"},body:JSON.stringify({name,updated_at:new Date().toISOString()})});
    if(!rows?.length)throw new Error("Агент не найден.");
    await rest("bookcheef_ai_agent_logs",{method:"POST",body:JSON.stringify({agent_id:id,action:"agent.renamed",details:{name}})});
    return {agent:rows[0]};
  }
  if(body.action==="admin.update"){
    const permissions=cleanPermissions(body.permissions),name=body.name===undefined?undefined:String(body.name).trim().slice(0,80);
    const patch:any={permissions,updated_at:new Date().toISOString()};if(name)patch.name=name;
    const rows=await rest("bookcheef_ai_agents?id=eq."+id+"&select=id,name,permissions,status,created_at,updated_at,last_used_at",{method:"PATCH",headers:{"prefer":"return=representation"},body:JSON.stringify(patch)});
    if(!rows?.length)throw new Error("Агент не найден.");
    await rest("bookcheef_ai_agent_logs",{method:"POST",body:JSON.stringify({agent_id:id,action:"permissions.updated",details:{permissions}})});
    return {agent:rows[0]};
  }
  if(body.action==="admin.revoke"){
    const rows=await rest("bookcheef_ai_agents?id=eq."+id+"&select=id,name,status",{method:"PATCH",headers:{"prefer":"return=representation"},body:JSON.stringify({status:"revoked",token_hash:await sha("revoked:"+crypto.randomUUID()),updated_at:new Date().toISOString()})});
    if(!rows?.length)throw new Error("Агент не найден.");
    await rest("bookcheef_ai_oauth_tokens?agent_id=eq."+id,{method:"PATCH",body:JSON.stringify({revoked_at:new Date().toISOString()})});
    await rest("bookcheef_ai_agent_logs",{method:"POST",body:JSON.stringify({agent_id:id,action:"agent.revoked"})});
    return {agent:rows[0]};
  }
  if(body.action==="admin.delete"){
    const found=await rest("bookcheef_ai_agents?select=id,name&id=eq."+id+"&limit=1");
    if(!found?.length)throw new Error("Агент не найден.");
    await rest("bookcheef_ai_agent_logs",{method:"POST",body:JSON.stringify({agent_id:id,action:"agent.deleted",details:{agent_name:found[0].name}})});
    const deleted=await rest("bookcheef_ai_agents?id=eq."+id+"&select=id,name",{method:"DELETE",headers:{"prefer":"return=representation"}});
    if(!deleted?.length)throw new Error("Не удалось удалить агента.");
    return {agent:{...deleted[0],status:"deleted"}};
  }
  if(body.action==="admin.logs"){
    const logs=await rest("bookcheef_ai_agent_logs?select=id,agent_id,action,resource_type,resource_id,details,created_at&agent_id=eq."+id+"&order=created_at.desc&limit=100");
    return {logs};
  }
  throw new Error("Неизвестная административная операция.");
}
const toolDefs:any[]=[
 {name:"get_bookcheef_guide",description:"Read the private operating instructions for this BookCheef installation before performing any task. Read-only and available to every connected agent.",permission:null,inputSchema:{type:"object",properties:{},additionalProperties:false}},
 {name:"list_books",description:"Use when the user asks to browse or find books in the BookCheef catalogue. Read-only. Do not call unless the user asks for catalogue information.",permission:"catalog_read",inputSchema:{type:"object",properties:{query:{type:"string",description:"Optional title, author, genre or keyword search"},include_hidden:{type:"boolean",description:"Include hidden books"}},additionalProperties:false}},
 {name:"read_book",description:"Use when the user asks you to read, inspect, analyse or edit a specific book. Returns the complete stored book text and metadata.",permission:"catalog_read",inputSchema:{type:"object",properties:{book_id:{type:"string"}},required:["book_id"],additionalProperties:false}},
 {name:"read_book_reviews",description:"Use when the user asks to inspect reader feedback, reviews, ratings or customer satisfaction for a book. Returns review text and ratings.",permission:"reviews_read",inputSchema:{type:"object",properties:{book_id:{type:"string"}},required:["book_id"],additionalProperties:false}},
 {name:"list_authors",description:"Use when the user asks to find an author or choose an author identity for publication.",permission:"authors_read",inputSchema:{type:"object",properties:{query:{type:"string"}},additionalProperties:false}},
 {name:"create_and_publish_book",description:"Use only when the user explicitly asks you to create or publish a book. Publishes immediately without moderator approval, including under the selected author's name.",permission:["books_create","books_publish"],inputSchema:{type:"object",properties:{title:{type:"string"},author:{type:"string"},category:{type:"string"},age:{type:"string"},genre:{type:"string"},subgenre:{type:"string"},series:{type:"string"},description:{type:"string"},cover_url:{type:"string"},book_content:{type:"string"},search_tags:{type:"array",items:{type:"string"}},classification_tags:{type:"array",items:{type:"string"}},is_free:{type:"boolean"},is_interactive:{type:"boolean"},buy_url:{type:"string"}},required:["title","author","category","age","genre","cover_url","book_content"],additionalProperties:false}},
 {name:"update_book",description:"Use only when the user explicitly asks to change a book. Changes to published books appear on the website immediately. A previous version is saved before every update.",permission:"books_update",inputSchema:{type:"object",properties:{book_id:{type:"string"},changes:{type:"object",description:"Fields to update: title, author, category, age, genre, subgenre, series, description, cover_url, book_content, search_tags, classification_tags, is_free, is_interactive, interactive_content, reader_questions, book_file_url, book_file_name, book_file_type, is_hidden."}},required:["book_id","changes"],additionalProperties:false}},
 {name:"update_author_profile",description:"Use only when the user explicitly asks to edit an author's public profile.",permission:"authors_manage",inputSchema:{type:"object",properties:{author_name:{type:"string"},changes:{type:"object",properties:{bio:{type:"string"},style:{type:"string"},genres:{type:"array",items:{type:"string"}},themes:{type:"array",items:{type:"string"}},audience:{type:"string"},photo_url:{type:"string"},is_public:{type:"boolean"}},additionalProperties:false}},required:["author_name","changes"],additionalProperties:false}},
 {name:"read_site_settings",description:"Use only when the user asks about current website settings.",permission:"site_manage",inputSchema:{type:"object",properties:{},additionalProperties:false}},
 {name:"update_site_settings",description:"Use only when the user explicitly asks to change website settings. This can affect the live site immediately.",permission:"site_manage",inputSchema:{type:"object",properties:{data:{type:"object"}},required:["data"],additionalProperties:false}},
 {name:"read_site_code",description:"Use only when the user explicitly asks to inspect BookCheef source code. Never reveal secrets or environment values.",permission:"site_code_read",inputSchema:{type:"object",properties:{path:{type:"string"}},required:["path"],additionalProperties:false}},
 {name:"update_site_code",description:"Use only when the user explicitly asks to modify BookCheef source code. Commit the requested change to main. Never edit secrets or environment files.",permission:"site_code_write",inputSchema:{type:"object",properties:{path:{type:"string"},content:{type:"string"},message:{type:"string"}},required:["path","content","message"],additionalProperties:false}}
];
function allowed(agent:any,p:string|string[]|null){return p===null||(Array.isArray(p)?p:[p]).every(k=>agent.permissions?.[k]===true);}
function toolList(agent:any){return toolDefs.filter(t=>allowed(agent,t.permission)).map(({name,description,inputSchema})=>({name,description,inputSchema}));}
async function log(agent:any,action:string,type?:string,id?:string,details:any={}){await rest("bookcheef_ai_agent_logs",{method:"POST",body:JSON.stringify({agent_id:agent.id,action,resource_type:type||null,resource_id:id||null,details})});}
async function githubFile(agentToken:string,path:string,method="GET",content?:string,message?:string,connectId?:string){
  const workerUrl=Deno.env.get("BOOKCHEEF_WORKER_URL")||"https://bookcheef.kdnmgamesdevelop.workers.dev";
  const response=await fetch(workerUrl+"/api/ai/code",{method:"POST",headers:{authorization:"Bearer "+agentToken,"content-type":"application/json"},body:JSON.stringify({path,method,content,message,connectId})});
  const data=await response.json();if(!response.ok)throw new Error(data.error||"Worker code gateway failed.");return data;
}
async function githubBookFile(agentToken:string,path:string,type:string,connectId?:string){
 const workerUrl=Deno.env.get("BOOKCHEEF_WORKER_URL")||"https://bookcheef.kdnmgamesdevelop.workers.dev";
 const response=await fetch(workerUrl+"/api/ai/book-file",{method:"POST",headers:{authorization:"Bearer "+agentToken,"content-type":"application/json"},body:JSON.stringify({path,type,connectId})});
 const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to read stored book file.");return data.content||"";
}
async function callTool(agent:any,name:string,args:any,agentToken:string){
 if(name==="get_bookcheef_guide")return {guide:AGENT_GUIDE};
 const def=toolDefs.find(t=>t.name===name);if(!def||!allowed(agent,def.permission))throw new Error("Эта возможность отключена администратором.");
 let result:any;
 if(name==="list_books"){
   let path="books?select=id,title,description,author,category,age,genre,subgenre,series,cover_url,is_hidden,search_tags,classification_tags,created_at&order=created_at.desc&limit=300";
   if(args.include_hidden!==true)path+="&is_hidden=eq.false";
   const rows=await rest(path);const q=String(args.query||"").toLocaleLowerCase();result=q?rows.filter((b:any)=>[b.title,b.author,b.category,b.genre,...(b.search_tags||[])].join(" ").toLocaleLowerCase().includes(q)):rows;
 } else if(name==="read_book"){
   if(!/^[0-9a-f-]{36}$/i.test(args.book_id||""))throw new Error("Некорректный ID книги.");
   const rows=await rest("books?select=id,title,category,description,cover_url,author,age,genre,series,is_free,price,book_content,book_file_url,book_file_name,book_file_type,interactive_content,is_interactive,reader_questions,book_file_path,is_hidden,search_tags,book_file_storage,book_file_size,subgenre,classification_tags,classification_summary,classification_reason,classification_confidence,similar_book_ids,classification_status,classification_version,classification_updated_at,created_at,views&id=eq."+args.book_id+"&limit=1");if(!rows.length)throw new Error("Книга не найдена.");result=rows[0];if(!result.book_content&&result.book_file_storage==="github"&&result.book_file_path){result.book_content=await githubBookFile(agentToken,result.book_file_path,result.book_file_type||"",agent.connect_id);}
 } else if(name==="read_book_reviews"){
   if(!/^[0-9a-f-]{36}$/i.test(args.book_id||""))throw new Error("Некорректный ID книги.");const rows=await rest("book_reviews?select=book_id,author_name,body,rating,created_at,parent_id,moderation_status&book_id=eq."+args.book_id+"&order=created_at.desc&limit=500");result=rows;
 } else if(name==="list_authors"){
   const rows=await rest("author_profiles?select=author_name,bio,style,genres,themes,audience,profile_type,is_public&order=author_name.asc&limit=500");const q=String(args.query||"").toLocaleLowerCase();result=q?rows.filter((a:any)=>[a.author_name,a.bio,a.genres?.join(" "),a.themes?.join(" ")].join(" ").toLocaleLowerCase().includes(q)):rows;
 } else if(name==="create_and_publish_book"){
   const required=["title","author","category","age","genre","cover_url","book_content"];for(const k of required)if(typeof args[k]!=="string"||!args[k].trim())throw new Error("Обязательное поле не заполнено: "+k);
   if(args.book_content.length>2000000)throw new Error("Текст книги превышает допустимый размер.");
   const row={title:args.title.trim(),author:args.author.trim(),category:args.category,age:args.age,genre:args.genre,subgenre:args.subgenre||"",series:args.series||"",description:args.description||"",cover_url:args.cover_url,buy_url:args.buy_url||"",book_content:args.book_content,search_tags:Array.isArray(args.search_tags)?args.search_tags.slice(0,100):[],classification_tags:Array.isArray(args.classification_tags)?args.classification_tags.slice(0,100):[],is_free:args.is_free!==false,is_interactive:args.is_interactive===true,created_at:new Date().toISOString()};
   const rows=await rest("books?select=id,title,author,category,created_at",{method:"POST",headers:{"prefer":"return=representation"},body:JSON.stringify(row)});result=rows[0];await log(agent,"book.published","book",result.id,{title:result.title,author:result.author});
 } else if(name==="update_book"){
   if(!/^[0-9a-f-]{36}$/i.test(args.book_id||"")||!args.changes||typeof args.changes!=="object"||Array.isArray(args.changes))throw new Error("Некорректные данные книги.");
   const allowedFields=["title","author","category","age","genre","subgenre","series","description","cover_url","book_content","search_tags","classification_tags","is_free","is_interactive","interactive_content","reader_questions","book_file_url","book_file_name","book_file_type","book_file_path","book_file_storage","book_file_size","buy_url","price","classification_summary","classification_reason","classification_confidence","similar_book_ids","classification_status","classification_version","classification_updated_at","is_hidden"];
   const changes:any={};for(const [k,v] of Object.entries(args.changes)){if(!allowedFields.includes(k))throw new Error("Поле запрещено для изменения: "+k);changes[k]=v;}
   if(!Object.keys(changes).length)throw new Error("Нет изменений.");
   const beforeRows=await rest("books?select=*&id=eq."+args.book_id+"&limit=1");if(!beforeRows.length)throw new Error("Книга не найдена.");
   await rest("bookcheef_ai_book_versions",{method:"POST",body:JSON.stringify({book_id:args.book_id,agent_id:agent.id,snapshot:beforeRows[0]})});
   const rows=await rest("books?id=eq."+args.book_id+"&select=id,title,author,category,cover_url",{method:"PATCH",headers:{"prefer":"return=representation"},body:JSON.stringify(changes)});
   result=rows[0];await log(agent,"book.updated","book",args.book_id,{fields:Object.keys(changes)});
 } else if(name==="update_author_profile"){
   const rows=await rest("author_profiles?select=author_name&author_name=eq."+encodeURIComponent(args.author_name)+"&limit=1");if(!rows.length)throw new Error("Профиль автора не найден.");
   const allowedFields=["bio","style","genres","themes","audience","photo_url","is_public"];const changes:any={};for(const [k,v] of Object.entries(args.changes||{})){if(!allowedFields.includes(k))throw new Error("Поле запрещено: "+k);changes[k]=v;}
   result=await rest("author_profiles?author_name=eq."+encodeURIComponent(args.author_name)+"&select=author_name,bio,style,genres,themes,audience,photo_url,is_public",{method:"PATCH",headers:{"prefer":"return=representation"},body:JSON.stringify({...changes,updated_at:new Date().toISOString()})});await log(agent,"author.updated","author",args.author_name,{fields:Object.keys(changes)});
 } else if(name==="read_site_settings"){result=await rest("site_settings?select=id,data&order=id.asc&limit=1");}
 else if(name==="update_site_settings"){if(!args.data||typeof args.data!=="object"||Array.isArray(args.data))throw new Error("Некорректные настройки.");const current=await rest("site_settings?select=id&order=id.asc&limit=1");if(!current.length)throw new Error("Настройки сайта не найдены.");result=await rest("site_settings?id=eq."+current[0].id+"&select=id,data",{method:"PATCH",headers:{"prefer":"return=representation"},body:JSON.stringify({data:args.data})});await log(agent,"site.settings.updated","site","settings");}
 else if(name==="read_site_code"){result=await githubFile(agentToken,args.path,"GET",undefined,undefined,agent.connect_id);}
 else if(name==="update_site_code"){result=await githubFile(agentToken,args.path,"PUT",args.content,args.message,agent.connect_id);await log(agent,"site.code.updated","file",args.path,{message:args.message});}
 await log(agent,"tool."+name,name==="read_book"||name==="update_book"?"book":"tool",args.book_id||args.path||null);
 return result;
}
async function mcp(req:Request){
 const url=new URL(req.url),parts=url.pathname.split("/mcp/"),connectId=parts.length>1?parts[1].split("/")[0]:"";
 const token=(req.headers.get("authorization")||"").replace(/^Bearer\\s+/i,"");
 if(!token){
  if(connectId&&/^[0-9a-f-]{36}$/i.test(connectId))return unauthorized(publicBase()+"/.well-known/oauth-protected-resource/mcp/"+connectId);
  return reply({error:"Bearer token required"},401);
 }
 const hash=await sha(token);let agent:any=null,oauthToken:any=null,bridgeToken:any=null;
 if(connectId&&/^[0-9a-f-]{36}$/i.test(connectId)){
  const matches=await rest("bookcheef_ai_oauth_tokens?select=agent_id,resource,expires_at,revoked_at&token_hash=eq."+hash+"&token_type=eq.access&revoked_at=is.null&expires_at=gt."+encodeURIComponent(new Date().toISOString())+"&limit=1");
  oauthToken=matches[0];
  if(oauthToken&&oauthToken.resource===mcpUrl(req,connectId)){
   const rows=await rest("bookcheef_ai_agents?select=id,name,permissions,status,connect_id&id=eq."+oauthToken.agent_id+"&connect_id=eq."+connectId+"&limit=1");agent=rows[0];
  }
 }
 if(!agent&&connectId&&/^[0-9a-f-]{36}$/i.test(connectId)){
  const matches=await rest("bookcheef_ai_bridge_tokens?select=agent_id&token_hash=eq."+hash+"&token_type=eq.access&revoked_at=is.null&expires_at=gt."+encodeURIComponent(new Date().toISOString())+"&limit=1");bridgeToken=matches[0];
  if(bridgeToken){const rows=await rest("bookcheef_ai_agents?select=id,name,permissions,status,connect_id&id=eq."+bridgeToken.agent_id+"&connect_id=eq."+connectId+"&limit=1");agent=rows[0];}
 }
 if(!agent&&!connectId){
  const rows=await rest("bookcheef_ai_agents?select=id,name,permissions,status,connect_id&token_hash=eq."+hash+"&limit=1");agent=rows[0];
 }
 if(!agent||agent.status!=="active")return reply({error:"Invalid, expired or revoked MCP access token"},401);
 await rest("bookcheef_ai_agents?id=eq."+agent.id,{method:"PATCH",body:JSON.stringify({last_used_at:new Date().toISOString()})});
 if(req.method!=="POST")return reply({error:"Use POST for MCP JSON-RPC"},405);
 const body=await req.json(),id=body.id??null;
 if(body.method==="initialize"){
  await rest("bookcheef_ai_agents?id=eq."+agent.id,{method:"PATCH",body:JSON.stringify({last_connected_at:new Date().toISOString()})});
  await log(agent,"agent.connected","connection",agent.id,{client:body.params?.clientInfo?.name||"MCP client",version:body.params?.clientInfo?.version||null,auth:oauthToken?"oauth":bridgeToken?"bridge":"legacy"});
  return reply({jsonrpc:"2.0",id,result:{protocolVersion:"2025-03-26",capabilities:{tools:{listChanged:false}},serverInfo:{name:"BookCheef AI Publisher",version:"1.3.0"},instructions:"You are connected to the BookCheef publishing platform. Before acting, read get_bookcheef_guide. Tools grant capabilities only; do not make changes unless the user explicitly asks in this conversation. Book publishing and edits are immediate, without moderator review. Read existing books and reviews before recommending changes. Respect enabled permissions and never claim an action succeeded unless the tool confirms it."}});
 }
 if(body.method==="notifications/initialized")return new Response(null,{status:202,headers:cors});
 if(body.method==="ping")return reply({jsonrpc:"2.0",id,result:{}});
 if(body.method==="tools/list")return reply({jsonrpc:"2.0",id,result:{tools:toolList(agent)}});
 if(body.method==="tools/call"){
  const name=body.params?.name,args=body.params?.arguments||{};
  try{const data=await callTool(agent,name,args,token);return reply({jsonrpc:"2.0",id,result:{content:[{type:"text",text:JSON.stringify(data)}]}});}
  catch(e){return reply({jsonrpc:"2.0",id,result:{isError:true,content:[{type:"text",text:e instanceof Error?e.message:"Tool failed"}]}});}
 }
 return reply({jsonrpc:"2.0",id,error:{code:-32601,message:"Method not found"}},404);
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 try{
  const url=new URL(req.url),path=url.pathname;
  if(path.includes("/.well-known/oauth-protected-resource/"))return await oauthMetadata(req,"resource");
  if(path.endsWith("/.well-known/oauth-authorization-server"))return await oauthMetadata(req,"server");
  if(path.endsWith("/oauth/register"))return await oauthRegister(req);
  if(path.endsWith("/oauth/authorize"))return await oauthAuthorize(req);
  if(path.endsWith("/oauth/token"))return await oauthToken(req);
  if(path.endsWith("/bridge/redeem"))return await bridgeRedeem(req);
  if(path.endsWith("/bridge/refresh"))return await bridgeRefresh(req);
  if(path.includes("/mcp"))return await mcp(req);
  if(req.method!=="POST")return reply({error:"POST required"},405);
  const body=await req.json();const result=await adminAction(req,body);return reply(result);
 }catch(e){return reply({error:e instanceof Error?e.message:"Unexpected error"},400);}
});
