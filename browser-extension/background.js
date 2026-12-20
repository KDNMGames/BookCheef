const BASE="https://bookcheef.kdnmgamesdevelop.workers.dev";
const CONNECT_ID="4a02a4e0-d6c9-437b-a17a-a242a935d92f";
const RESOURCE=BASE+"/mcp/"+CONNECT_ID;
function installContextMenus(){
 chrome.contextMenus.removeAll(()=>{
  void chrome.runtime.lastError;
  chrome.contextMenus.create({id:"litosfera-text",title:"Передать выделенный текст в Litosfera",contexts:["selection"],documentUrlPatterns:["https://chatgpt.com/*"]});
  chrome.contextMenus.create({id:"litosfera-image",title:"Передать изображение в Litosfera",contexts:["image"],documentUrlPatterns:["https://chatgpt.com/*"]});
 });
}
chrome.runtime.onInstalled.addListener(installContextMenus);
chrome.runtime.onStartup.addListener(installContextMenus);
function bytesToBase64(bytes){let binary="";for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(binary);}
chrome.contextMenus.onClicked.addListener(async(info)=>{
 if(info.menuItemId==="litosfera-text"&&info.selectionText){await chrome.storage.local.set({capturedText:info.selectionText,capturedAt:Date.now()});chrome.action.openPopup().catch(()=>{});}
 if(info.menuItemId==="litosfera-image"&&info.srcUrl){
  try{const r=await fetch(info.srcUrl,{credentials:"include"});if(!r.ok)throw new Error("Не удалось получить изображение ("+r.status+").");const blob=await r.blob();if(!["image/png","image/jpeg","image/webp","image/gif"].includes(blob.type.toLowerCase()))throw new Error("Неподдерживаемый формат: "+blob.type);if(blob.size>6*1024*1024)throw new Error("Изображение больше 6 МБ.");const ext={"image/png":"png","image/jpeg":"jpg","image/webp":"webp","image/gif":"gif"}[blob.type];const dataUrl="data:"+blob.type+";base64,"+bytesToBase64(new Uint8Array(await blob.arrayBuffer()));await chrome.storage.local.set({capturedImage:{dataUrl,mimeType:blob.type,fileName:"chatgpt-image."+ext},capturedAt:Date.now(),captureError:null});chrome.action.openPopup().catch(()=>{});}
  catch(e){await chrome.storage.local.set({captureError:String(e.message||e)});}
 }
});
async function post(path,data){
 const r=await fetch(BASE+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data||{})});
 let d={};try{d=await r.json();}catch{}
 if(!r.ok)throw new Error(d.error||"Ошибка сервера ("+r.status+").");
 return d;
}
async function connect(code){
 const d=await post("/bridge/redeem",{code:String(code||"").trim()});
 if(!d.access_token||!d.refresh_token)throw new Error("Сервер не вернул токены подключения.");
 await chrome.storage.local.set({bridgeTokens:{access_token:d.access_token,refresh_token:d.refresh_token,expires_at:Date.now()+(d.expires_in||3600)*1000,resource:d.resource||RESOURCE},sessionId:null,lastError:null});
 return {ok:true};
}
async function accessToken(){
 const s=await chrome.storage.local.get("bridgeTokens"),t=s.bridgeTokens;
 if(!t?.access_token||!t?.refresh_token)throw new Error("Сначала подключи BookCheef по одноразовому коду.");
 if(t.expires_at&&Date.now()<t.expires_at-60000)return t.access_token;
 const d=await post("/bridge/refresh",{refresh_token:t.refresh_token});
 if(!d.access_token)throw new Error("Не удалось обновить сессию. Создай новый код подключения.");
 await chrome.storage.local.set({bridgeTokens:{...t,access_token:d.access_token,expires_at:Date.now()+(d.expires_in||3600)*1000},lastError:null});
 return d.access_token;
}
async function mcp(method,params){
 const headers={"authorization":"Bearer "+await accessToken(),"content-type":"application/json","accept":"application/json, text/event-stream"};
 const {sessionId,bridgeTokens}=await chrome.storage.local.get(["sessionId","bridgeTokens"]);const resource=bridgeTokens?.resource||RESOURCE;if(sessionId){headers["mcp-session-id"]=sessionId;headers["mcp-protocol-version"]="2024-11-05";}
 const r=await fetch(resource,{method:"POST",headers,body:JSON.stringify({jsonrpc:"2.0",id:Date.now(),method,params:params||{}})});
 if(r.status===401){await chrome.storage.local.remove(["bridgeTokens","sessionId"]);throw new Error("Доступ истёк или отозван. Создай новый код подключения в BookCheef.");}
 const sid=r.headers.get("mcp-session-id");if(sid)await chrome.storage.local.set({sessionId:sid});
 const raw=await r.text();if(!r.ok)throw new Error("MCP "+r.status+": "+raw.slice(0,400));
 if(method.startsWith("notifications/")||r.status===202||r.status===204)return {};
 let d;try{d=JSON.parse(raw);}catch{const lines=raw.split(/\r?\n/).filter(x=>x.startsWith("data:"));if(lines.length)d=JSON.parse(lines[lines.length-1].slice(5).trim());else throw new Error("Неожиданный ответ MCP.");}
 if(d.error)throw new Error(d.error.message||"Ошибка MCP");return d.result;
}
async function tools(){await mcp("initialize",{protocolVersion:"2025-03-26",capabilities:{},clientInfo:{name:"Litosfera Bridge",version:"0.2.3"}});await mcp("notifications/initialized",{});return await mcp("tools/list",{});}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 (async()=>{try{
  if(msg.type==="CONNECT")return await connect(msg.code);
  if(msg.type==="STATUS"){const s=await chrome.storage.local.get(["bridgeTokens","capturedText","capturedImage","captureError","lastError"]);return {...s,connected:!!s.bridgeTokens?.access_token};}
  if(msg.type==="TOOLS")return await tools();
  if(msg.type==="CALL_TOOL")return await mcp("tools/call",{name:msg.name,arguments:msg.arguments||{}});
  if(msg.type==="CLEAR_CAPTURE"){await chrome.storage.local.remove(["capturedText","capturedImage","captureError"]);return {ok:true};}
  if(msg.type==="DISCONNECT"){await chrome.storage.local.remove(["bridgeTokens","sessionId","lastError"]);return {ok:true};}
  if(msg.type==="CAPTURE_TEXT"){await chrome.storage.local.set({capturedText:msg.text||""});return {ok:true};}
  return {error:"Неизвестная команда расширения."};
 }catch(e){return {error:String(e.message||e)};}})().then(reply);return true;
});
