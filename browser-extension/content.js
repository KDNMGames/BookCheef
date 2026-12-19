if(location.origin==="https://bookcheef.kdnmgamesdevelop.workers.dev"&&location.pathname==="/litosfera-bridge-callback.html"){
 chrome.runtime.sendMessage({type:"OAUTH_CALLBACK",url:location.href},()=>{void chrome.runtime.lastError;});
}else{
 document.addEventListener("keydown",e=>{
  if(e.altKey&&e.shiftKey&&e.code==="KeyL"){
   const t=window.getSelection()?.toString().trim();
   if(t)chrome.runtime.sendMessage({type:"CAPTURE_TEXT",text:t},()=>{void chrome.runtime.lastError;});
  }
 });
}
