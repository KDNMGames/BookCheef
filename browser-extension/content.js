document.addEventListener("keydown",e=>{
 if(e.altKey&&e.shiftKey&&e.code==="KeyL"){
  const t=window.getSelection()?.toString().trim();
  if(t)chrome.runtime.sendMessage({type:"CAPTURE_TEXT",text:t},()=>{void chrome.runtime.lastError;});
 }
});