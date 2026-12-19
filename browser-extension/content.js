if(location.href.startsWith("https://bookcheef.kdnmgamesdevelop.workers.dev/litosfera-bridge-callback.html")){
 const message=document.querySelector("body p")||document.body.appendChild(document.createElement("p"));
 message.textContent="Передаём подтверждение в Litosfera Bridge…";
 chrome.runtime.sendMessage({type:"OAUTH_CALLBACK",url:location.href},response=>{
  const err=chrome.runtime.lastError;
  if(err){message.textContent="Не удалось связаться с расширением: "+err.message;return;}
  if(response?.ok){message.textContent="Авторизация Litosfera Bridge завершена. Это окно можно закрыть.";return;}
  message.textContent="Не удалось завершить подключение: "+(response?.error||"расширение не подтвердило авторизацию");
 });
}else{
 document.addEventListener("keydown",e=>{
  if(e.altKey&&e.shiftKey&&e.code==="KeyL"){
   const t=window.getSelection()?.toString().trim();
   if(t)chrome.runtime.sendMessage({type:"CAPTURE_TEXT",text:t},()=>{void chrome.runtime.lastError;});
  }
 });
}