const BASE="https://bookcheef.kdnmgamesdevelop.workers.dev";
const CONNECT_ID="4a02a4e0-d6c9-437b-a17a-a242a935d92f";
const RESOURCE=BASE+"/mcp/"+CONNECT_ID;
const REDIRECT=BASE+"/litosfera-bridge-callback.html";
const SCOPES=["catalog_read","reviews_read","authors_read","books_create","books_update","books_publish","authors_manage","site_manage","site_code_read","site_code_write"].join(" ");
let oauthCallbackProcessing=false;
function installContextMenus(){
 chrome.contextMenus.removeAll(()=>{
  chrome.runtime.lastError;
  chrome.contextMenus.create({id:"litosfera-text",title:"Передать выделенный текст в Litosfera",contexts:["selection"],documentUrlPatterns:["https://chatgpt.com/*"]});
  chrome.contextMenus.create({id:"litosfera-image",title:"Передать изображение в Litosfera",contexts:["image"],documentUrlPatterns:["https://chatgpt.com/*"]});
 });
}
chrome.runtime.onInstalled.addListener(installContextMenus);
chrome.runtime.onStartup.addListener(installContextMenus);
chrome.contextMenus.onClicked.addListener(async(info)=>{
 if(info.menuItemId==="litosfera-text"&&info.selectionText){await chrome.storage.local.set({capturedText:info.selectionText,capturedAt:Date.now()});chrome.action.openPopup().catch(()=>{});}
 if(info.menuItemId==="litosfera-image"&&info.srcUrl){
  try{
   const r=await fetch(info.srcUrl,{credentials:"include"});if(!r.ok)throw new Error("Не удалось получить изображение ("+r.status+").");
   const blob=await r.blob();if(!["image/png","image/jpeg","image/webp","image/gif"].includes(blob.type.toLowerCase()))throw new Error("Неподдерживаемый формат: "+blob.type);
   if(blob.size>6*1024*1024)throw new Error("Изображение больше 6 МБ.");
   const bytes=new Uint8Array(await blob.arrayBuffer());const dataUrl="data:"+blob.type+";base64,"+bytesToBase64(bytes);
   const ext={"image/png":"png","image/jpeg":"jpg","image/webp":"webp","image/gif":"gif"}[blob.type];
   await chrome.storage.local.set({capturedImage:{dataUrl:dataUrl,mimeType:blob.type,fileName:"chatgpt-image."+ext},capturedAt:Date.now()});chrome.action.openPopup().catch(()=>{});
  }catch(e){await chrome.storage.local.set({captureError:String(e.message||e)});}
 }
});
function bytesToBase64(bytes){
 let binary="";
 for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
 return btoa(binary);
}
const b64url=b=>bytesToBase64(new Uint8Array(b)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/g,"");
async function hash(v){return b64url(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v)));}
function random(n){return b64url(crypto.getRandomValues(new Uint8Array(n)));}
async function connect(){
 let {clientId}=await chrome.storage.local.get("clientId");
 if(!clientId){const r=await fetch(BASE+"/oauth/register",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({client_name:"Litosfera Bridge (Chrome)",redirect_uris:[REDIRECT],token_endpoint_auth_method:"none"})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Регистрация OAuth-клиента не удалась.");clientId=d.client_id;await chrome.storage.local.set({clientId});}
 const verifier=random(48),state=random(24),challenge=await hash(verifier);
 await chrome.storage.local.set({oauthPending:{verifier,state,clientId},lastError:null});
 const u=new URL(BASE+"/oauth/authorize");
 const p={response_type:"code",client_id:clientId,redirect_uri:REDIRECT,code_challenge:challenge,code_challenge_method:"S256",resource:RESOURCE,state:state,scope:SCOPES};
 Object.keys(p).forEach(k=>u.searchParams.set(k,p[k]));
 const tab=await new Promise((resolve,reject)=>{
  try{
   chrome.tabs.create({url:u.toString(),active:true},createdTab=>{
    const err=chrome.runtime.lastError;
    if(err)reject(new Error("Не удалось открыть вкладку авторизации: "+err.message));
    else if(!createdTab?.id)reject(new Error("Браузер не вернул ID вкладки авторизации."));
    else resolve(createdTab);
   });
  }catch(e){reject(new Error("Ошибка открытия вкладки авторизации: "+(e.message||String(e))));}
 });
 await chrome.storage.local.set({oauthTabId:tab.id});
 return {tabId:tab.id,authorizationUrl:u.toString()};
}
async function exchange(code,pending){
 const body=new URLSearchParams({grant_type:"authorization_code",client_id:pending.clientId,code:code,redirect_uri:REDIRECT,code_verifier:pending.verifier,resource:RESOURCE});
 const r=await fetch(BASE+"/oauth/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:body});const d=await r.json();if(!r.ok)throw new Error(d.error||"Обмен OAuth-кода не удался.");
 d.expires_at=Date.now()+(d.expires_in||3600)*1000;await chrome.storage.local.set({tokens:d,oauthPending:null,lastError:null,oauthCompletedAt:Date.now()});
}
async function handleOAuthCallback(callbackUrl){
 const u=new URL(callbackUrl);
 const params=new URLSearchParams(u.search);
 const fragment=new URLSearchParams(u.hash.replace(/^#/,""));
 for(const [key,value] of fragment)if(!params.has(key))params.set(key,value);
 const {oauthPending,tokens}=await chrome.storage.local.get(["oauthPending","tokens"]);
 if(tokens?.access_token&&!oauthPending)return {ok:true,alreadyConnected:true};
 if(!oauthPending)throw new Error("Запрос авторизации не найден. Нажми «Подключиться к BookCheef» ещё раз.");
 if(params.get("state")!==oauthPending.state)throw new Error("OAuth state не совпадает. Запусти подключение заново.");
 if(params.get("error"))throw new Error(params.get("error_description")||params.get("error"));
 const code=params.get("code");
 if(!code)throw new Error("В адресе возврата отсутствует OAuth-код.");
 await exchange(code,oauthPending);
 return {ok:true};
}
async function processOAuthCallback(callbackUrl,tabId){
 if(oauthCallbackProcessing)return {ok:false,processing:true};
 oauthCallbackProcessing=true;
 try{
  const result=await handleOAuthCallback(callbackUrl);
  await chrome.storage.local.set({oauthTabId:tabId??null,lastError:null});
  return result;
 }catch(e){
  await chrome.storage.local.set({oauthTabId:tabId??null,lastError:String(e.message||e),oauthPending:null});
  throw e;
 }finally{oauthCallbackProcessing=false;}
}
// Fallback: отслеживаем смену URL, не дожидаясь отдельного события complete.
chrome.tabs.onUpdated.addListener((tabId,changeInfo,tab)=>{
 const callbackUrl=changeInfo.url||tab?.url||"";
 if(!callbackUrl.startsWith(REDIRECT)||oauthCallbackProcessing)return;
 processOAuthCallback(callbackUrl,tabId).catch(()=>{});
});
async function token(){
 const s=await chrome.storage.local.get(["tokens","clientId"]);let t=s.tokens;if(!t?.access_token)throw new Error("Сначала подключи BookCheef.");
 if(t.expires_at&&Date.now()<t.expires_at-60000)return t.access_token;
 const body=new URLSearchParams({grant_type:"refresh_token",client_id:s.clientId,refresh_token:t.refresh_token,resource:RESOURCE});
 const r=await fetch(BASE+"/oauth/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:body});const d=await r.json();if(!r.ok){await chrome.storage.local.remove("tokens");throw new Error("Сессия истекла. Подключи BookCheef заново.");}
 d.expires_at=Date.now()+(d.expires_in||3600)*1000;await chrome.storage.local.set({tokens:d});return d.access_token;
}
async function mcp(method,params){
 const headers={"authorization":"Bearer "+await token(),"content-type":"application/json","accept":"application/json, text/event-stream"};
 const {sessionId}=await chrome.storage.local.get("sessionId");if(sessionId){headers["mcp-session-id"]=sessionId;headers["mcp-protocol-version"]="2024-11-05";}
 const r=await fetch(RESOURCE,{method:"POST",headers:headers,body:JSON.stringify({jsonrpc:"2.0",id:Date.now(),method:method,params:params||{}})});
 if(r.status===401){await chrome.storage.local.remove(["tokens","sessionId"]);throw new Error("Авторизация истекла. Подключи BookCheef заново.");}
 const sid=r.headers.get("mcp-session-id");if(sid)await chrome.storage.local.set({sessionId:sid});
 const raw=await r.text();if(!r.ok)throw new Error("MCP "+r.status+": "+raw.slice(0,400));if(method.startsWith("notifications/")||r.status===202||r.status===204)return {};
 let d;try{d=JSON.parse(raw);}catch{const eventLines=raw.split(/\r?\n/).filter(x=>x.startsWith("data:"));if(eventLines.length)d=JSON.parse(eventLines[eventLines.length-1].slice(5).trim());else throw new Error("Неожиданный ответ MCP.");}
 if(d.error)throw new Error(d.error.message||"Ошибка MCP");return d.result;
}
async function tools(){await mcp("initialize",{protocolVersion:"2024-11-05",capabilities:{},clientInfo:{name:"litosfera-bridge",version:"0.1.3"}});await mcp("notifications/initialized",{});return await mcp("tools/list",{});}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 (async()=>{try{
  if(msg.type==="CONNECT"){await connect();return {ok:true};}
  if(msg.type==="OAUTH_CALLBACK")return await processOAuthCallback(msg.url,sender.tab?.id);
  if(msg.type==="STATUS"){const s=await chrome.storage.local.get(["tokens","oauthPending","lastError","capturedText","capturedImage","captureError"]);return {...s,connected:!!s.tokens?.access_token};}
  if(msg.type==="TOOLS")return await tools();
  if(msg.type==="CALL_TOOL")return await mcp("tools/call",{name:msg.name,arguments:msg.arguments||{}});
  if(msg.type==="CLEAR_CAPTURE"){await chrome.storage.local.remove(["capturedText","capturedImage","captureError"]);return {ok:true};}
  if(msg.type==="DISCONNECT"){await chrome.storage.local.remove(["tokens","sessionId","oauthPending"]);return {ok:true};}
  if(msg.type==="CAPTURE_TEXT"){await chrome.storage.local.set({capturedText:msg.text||""});return {ok:true};}
 }catch(e){return {error:String(e.message||e)};}})().then(reply);return true;
});