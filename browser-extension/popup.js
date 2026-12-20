const $=id=>document.getElementById(id);let tools=[];let toolsLoaded=false;let polling=false;
const send=m=>new Promise((resolve,reject)=>{
 try{chrome.runtime.sendMessage(m,response=>{
  const e=chrome.runtime.lastError;
  if(e)reject(new Error(e.message));
  else if(response===undefined)reject(new Error("Фоновый процесс не ответил. Обнови расширение на browser://extensions/."));
  else resolve(response);
 });}catch(e){reject(e);}
});
async function status(){
 const el=$("status");
 try{
  const s=await send({type:"STATUS"});
  el.textContent=s.connected?"BookCheef подключён":s.lastError?"Ошибка подключения: "+s.lastError:"BookCheef не подключён";
  el.className="status "+(s.connected?"ok":"bad");
  $("connectPanel").hidden=!!s.connected;$("workspace").hidden=!s.connected;
  $("capturedText").value=s.capturedText||"";
  $("imageInfo").textContent=s.capturedImage?s.capturedImage.fileName+" · "+s.capturedImage.mimeType:"Изображение не выбрано";
  $("captureError").textContent=s.captureError||s.lastError||"";
  return s;
 }catch(e){el.textContent="Ошибка расширения: "+(e.message||String(e));el.className="status bad";throw e;}
}
async function loadTools(){$("reload").disabled=true;try{const r=await send({type:"TOOLS"});if(r?.error)throw new Error(r.error);tools=r.tools||[];$("toolSelect").innerHTML='<option value="">Выбери инструмент…</option>'+tools.map(t=>'<option value="'+t.name+'">'+t.name+'</option>').join("");$("toolDescription").textContent="Доступно инструментов: "+tools.length;}catch(e){$("toolDescription").textContent=e.message||String(e);}finally{$("reload").disabled=false;}}
$("connect").onclick=async()=>{
 const b=$("connect"),code=$("connectCode").value.trim();if(!code){$("status").textContent="Введи одноразовый код из админ-панели BookCheef.";return;}
 b.disabled=true;$("status").textContent="Проверяем код подключения…";$("status").className="status";
 try{const r=await send({type:"CONNECT",code});if(r?.error)throw new Error(r.error);$("connectCode").value="";await refreshStatus();}
 catch(e){$("status").textContent="Не удалось подключиться: "+(e.message||String(e));$("status").className="status bad";}
 finally{b.disabled=false;}
};
$("reload").onclick=loadTools;$("clear").onclick=async()=>{await send({type:"CLEAR_CAPTURE"});$("capturedText").value="";$("imageInfo").textContent="Изображение не выбрано";$("imageFile").value="";};
$("toolSelect").onchange=()=>{const t=tools.find(x=>x.name===$("toolSelect").value);$("toolDescription").textContent=t?.description||"";const a={};(t?.inputSchema?.required||[]).forEach(k=>a[k]="");const selected=$("capturedText").value.trim();const props=t?.inputSchema?.properties||{};const textKey=Object.keys(props).find(k=>["book_content","content","text","chapter_text"].includes(k));if(selected&&textKey)a[textKey]=selected;$("arguments").value=JSON.stringify(a,null,2);};
$("imageFile").onchange=async()=>{
 const f=$("imageFile").files?.[0];if(!f)return;
 if(!["image/png","image/jpeg","image/webp","image/gif"].includes(f.type.toLowerCase())){$("captureError").textContent="Выбери PNG, JPEG, WebP или GIF.";return;}
 if(!f.size||f.size>6*1024*1024){$("captureError").textContent="Файл должен быть не пустым и не больше 6 МБ.";return;}
 try{const url=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(new Error("Не удалось прочитать изображение."));r.readAsDataURL(f);});
 await chrome.storage.local.set({capturedImage:{dataUrl:url,mimeType:f.type,fileName:f.name,size:f.size},captureError:null});
 $("imageInfo").textContent=f.name+" · "+f.type+" · "+(f.size/1048576).toFixed(2)+" МБ";$("captureError").textContent="";
 }catch(e){$("captureError").textContent=e.message||String(e);}
};
$("injectImage").onclick=async()=>{const s=await send({type:"STATUS"}),img=s.capturedImage;if(!img){$("captureError").textContent="Сначала выбери изображение.";return;}let a;try{a=JSON.parse($("arguments").value||"{}");}catch{$("captureError").textContent="Некорректный JSON.";return;}const t=tools.find(x=>x.name===$("toolSelect").value);if(!t){$("captureError").textContent="Выбери инструмент загрузки.";return;}const p=t.inputSchema?.properties||{},k=Object.keys(p).find(x=>/base64|data_url|image_data|file_data/i.test(x));if(!k){$("captureError").textContent="В схеме инструмента нет Base64-поля. Автоматически менять формат передачи небезопасно.";return;}a[k]=img.dataUrl.split(",")[1];if(p.mime_type)a.mime_type=img.mimeType;if(p.file_name)a.file_name=img.fileName;$("arguments").value=JSON.stringify(a,null,2);$("captureError").textContent="Изображение добавлено. Проверь обязательные поля."};
$("run").onclick=async()=>{const n=$("toolSelect").value;if(!n){$("result").textContent="Выбери инструмент.";return;}if(/publish/i.test(n)&&!confirm("Этот инструмент может сразу опубликовать книгу на сайте. Продолжить?"))return;let a;try{a=JSON.parse($("arguments").value||"{}");}catch{$("result").textContent="Некорректный JSON.";return;}$("run").disabled=true;$("result").textContent="Выполняется…";try{const r=await send({type:"CALL_TOOL",name:n,arguments:a});$("result").textContent=JSON.stringify(r,null,2);}catch(e){$("result").textContent=e.message||String(e);}finally{$("run").disabled=false;}};
$("disconnect").onclick=async()=>{await send({type:"DISCONNECT"});toolsLoaded=false;await status();};
async function refreshStatus(){
 if(polling)return;
 polling=true;
 try{
  const s=await status();
  if(s.connected&&!toolsLoaded){await loadTools();toolsLoaded=true;}
  if(!s.connected)toolsLoaded=false;
 }catch(e){$("toolDescription").textContent=e.message||String(e);}
 finally{polling=false;}
}
refreshStatus();
setInterval(refreshStatus,1200);