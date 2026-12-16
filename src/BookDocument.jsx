import React,{useEffect,useState} from 'react';
import DOMPurify from 'dompurify';

const IMAGE_FALLBACK='data:image/svg+xml;charset=UTF-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420"><rect width="640" height="420" fill="#211d29"/><g fill="none" stroke="#a98b5d" stroke-width="12"><rect x="220" y="105" width="200" height="180" rx="14"/><circle cx="275" cy="160" r="18"/><path d="m235 260 65-65 42 42 30-30 33 53"/></g><text x="320" y="345" fill="#d7c6a7" font-family="sans-serif" font-size="22" text-anchor="middle">Изображение недоступно</text></svg>');
function sanitizeBookText(value){
  const fragment=DOMPurify.sanitize(value,{
    RETURN_DOM_FRAGMENT:true,
    ALLOWED_TAGS:['nav','h2','h3','p','ol','li','a','figure','img','figcaption','strong','em','br'],
    ALLOWED_ATTR:['id','class','href','src','alt','width','height','loading','decoding','target','rel'],
    ALLOW_DATA_ATTR:false,
    ALLOWED_URI_REGEXP:/^(?:#|https?:|mailto:|tel:|data:image\/(?:png|jpeg|jpg|gif|webp);base64,)/i,
  });
  for(const image of fragment.querySelectorAll('img')){
    const src=image.getAttribute('src')||'';
    const safe=normalizeDocumentInlineImage(src);
    if(!safe)image.removeAttribute('src');
    else image.setAttribute('src',safe);
  }
  const wrapper=document.createElement('div');wrapper.append(fragment);for(const link of wrapper.querySelectorAll('a[href]')){if(/^(https?:|mailto:|tel:)/i.test(link.getAttribute('href')||'')){link.setAttribute('target','_blank');link.setAttribute('rel','noopener noreferrer');}}return wrapper.innerHTML;
}
function normalizeDocumentInlineImage(value){
  const match=String(value||'').trim().match(/^data:image\/(png|jpeg|jpg|gif|webp);base64,([\s\S]+)$/i);
  if(!match)return null;
  const mime=match[1].toLowerCase()==='jpg'?'jpeg':match[1].toLowerCase();
  const encoded=match[2].replace(/\s+/g,'');
  if(encoded.length>8*1024*1024||encoded.length<4||encoded.length%4!==0||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded))return null;
  return 'data:image/'+mime+';base64,'+encoded;
}
function prepareBookHtml(value){
  const wrapper=document.createElement('div');wrapper.innerHTML=value;
  for(const link of wrapper.querySelectorAll('a[href]')){
    if(/^(https?:|mailto:|tel:)/i.test(link.getAttribute('href')||'')){
      link.setAttribute('target','_blank');link.setAttribute('rel','noopener noreferrer');
    }
  }
  return wrapper.innerHTML;
}
function renderTextLinks(value){
  const source=String(value??''),pattern=/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)|(https?:\/\/[^\s<>"'\u00a0]+|www\.[^\s<>"'\u00a0]+|mailto:[^\s<>"'\u00a0]+|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s<>"'\u00a0]*)?)/gi;
  const result=[];let last=0,match,index=0;
  while((match=pattern.exec(source))!==null){
    const markdown=Boolean(match[1]),raw=markdown?match[2]:match[3];let clean=raw;
    while(/[.,!?;:»”’)}\]]$/.test(clean))clean=clean.slice(0,-1);
    if(!clean)continue;
    if(match.index>last)result.push(source.slice(last,match.index));
    const href=/^(?:www\.|(?!https?:\/\/|mailto:)[a-z0-9-]+\.[a-z]{2,})/i.test(clean)?'https://'+clean:clean;
    result.push(<a className="book-text-link" key={'document-link-'+index++} href={href} target="_blank" rel="noopener noreferrer">{markdown?match[1]:clean}</a>);
    if(clean.length<raw.length)result.push(raw.slice(clean.length));
    last=match.index+match[0].length;
  }
  if(last<source.length)result.push(source.slice(last));
  return result;
}
function normalizeDocumentText(value){
  const normalized=String(value??'').replace(/^\uFEFF/,'').replace(/\\r\\n|\\n|\\r/g,'\n').replace(/\r\n?/g,'\n').replace(/\\(?=#{1,6}\s)/g,'').replace(/^\s*\\\s*$/gm,'').replace(/[ \t]+\n/g,'\n');
  const lines=normalized.split('\n'),out=[];let lastHeading='';
  for(const line of lines){const trimmed=line.trim(),heading=trimmed.match(/^#{1,6}\s+(.+)$/);if(heading){const key=heading[1].trim().replace(/\s+/g,' ').toLocaleLowerCase('ru');if(key===lastHeading)continue;lastHeading=key;out.push(trimmed);}else{if(trimmed)lastHeading='';out.push(line);}}
  return out.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
function renderDocumentInline(value){
  const source=String(value??''),pattern=/!\[([^\]]*)\]\((data:image\/[^;)\s]+;base64,[A-Za-z0-9+/=\s]+)\)/gi;
  const result=[];let last=0,match,index=0;
  while((match=pattern.exec(source))!==null){
    if(match.index>last)result.push(...renderTextLinks(source.slice(last,match.index)));
    const src=normalizeDocumentInlineImage(match[2]),alt=match[1]||'Иллюстрация';
    result.push(src?<figure className="reader-figure chapter-illustration" key={'document-image-'+index}><img src={src} alt={alt} loading="lazy" decoding="async"/>{match[1]&&<figcaption>{match[1]}</figcaption>}</figure>:<span className="inline-image-error" key={'document-image-error-'+index}>Иллюстрация не поддерживается или превышает допустимый размер.</span>);
    index++;last=match.index+match[0].length;
  }
  if(last<source.length)result.push(...renderTextLinks(source.slice(last)));
  return result;
}
function renderDocumentText(value){
  return normalizeDocumentText(value).split(/\n\s*\n/).filter(block=>block.trim()).map((block,i)=>{
    const raw=block.trim(),heading=raw.match(/^(#{1,3})\s+(.+)$/);
    if(heading){const Tag=heading[1].length===1?'h1':heading[1].length===2?'h2':'h3';return <Tag className={'reader-chapter-heading reader-chapter-level-'+heading[1].length} key={i}>{renderTextLinks(heading[2])}</Tag>;}
    return <React.Fragment key={i}>{renderDocumentInline(raw.replace(/\n/g,' '))}</React.Fragment>;
  });
}
function handleImageError(event){
  const image=event.target;
  if(image?.tagName!=='IMG'||image.dataset.imageFallback==='true')return;
  image.dataset.imageFallback='true';
  image.src=IMAGE_FALLBACK;
  image.alt=image.alt?'Изображение недоступно: '+image.alt:'Изображение недоступно';
}

export default function BookDocument({url,fileName='',fileType=''}) {
  const [html,setHtml]=useState('');
  const [text,setText]=useState('');
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const type=(fileType||fileName.split('.').pop()||'').toLowerCase();
  const native=type==='html'&&fileName.toLowerCase().endsWith('.bookcheef.html');

  useEffect(()=>{
    let active=true;
    const controller=new AbortController();
    async function read(){
      setLoading(true);setError('');setHtml('');setText('');
      try{
        if(type==='pdf'||['png','jpg','jpeg','webp','gif','bmp','avif','svg'].includes(type)){setLoading(false);return;}
        const response=await fetch(url,{signal:controller.signal,...(native?{cache:'no-store'}:{})});
        if(!response.ok)throw new Error('Не удалось загрузить документ ('+response.status+').');
        if(type==='docx'){
          const buffer=await response.arrayBuffer();
          const {default:mammoth}=await import('mammoth');
          const result=await mammoth.convertToHtml({arrayBuffer:buffer},{
            convertImage:mammoth.images.inline(async image=>({src:'data:'+image.contentType+';base64,'+await image.read('base64')}))
          });
          if(active)setHtml(prepareBookHtml(DOMPurify.sanitize(result.value,{ALLOWED_URI_REGEXP:/^(?:(?:https?|mailto|tel):|data:image\/(?:png|jpeg|jpg|gif|webp|bmp);base64,)/i})));
        }else if(['txt','md','markdown','rtf'].includes(type)){
          const value=await response.text();
          const clean=type==='rtf'?value.replace(/\\\\'[0-9a-f]{2}/gi,'').replace(/\\\\[a-z]+-?\\d* ?/gi,'').replace(/[{}]/g,''):value;
          if(active)setText(clean.replace(/^\\uFEFF/,''));
        }else if(['html','htm'].includes(type)){
          const value=await response.text();
          if(active)setHtml(native?sanitizeBookText(value):prepareBookHtml(DOMPurify.sanitize(value)));
        }else{
          throw new Error('Формат .'+type+' не поддерживается для чтения. Можно скачать оригинал.');
        }
      }catch(e){if(active)setError(e.message||'Ошибка чтения документа.');}
      finally{if(active)setLoading(false);}
    }
    read();
    return()=>{active=false;controller.abort();};
  },[url,type,native]);

  function followChapter(event){
    const link=event.target.closest('a[href^="#"]');
    if(!link||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const id=link.getAttribute('href').slice(1);
    if(!/^ch\d{3}$/.test(id))return;
    const heading=event.currentTarget.querySelector('#'+id);
    if(!heading)return;
    event.preventDefault();
    heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({behavior:'instant'});
  }
  if(type==='pdf')return <div className="pdf-document-frame"><iframe title={fileName||'PDF книги'} src={url}/></div>;
  if(['png','jpg','jpeg','webp','gif','bmp','avif','svg'].includes(type))return <figure className="document-image-viewer"><img src={url} alt={fileName||'Иллюстрация книги'} onError={handleImageError}/></figure>;
  if(loading)return <p className="document-status" data-reader-incomplete data-reader-pending>Загружаем документ…</p>;
  if(error)return <div className="document-error" data-reader-incomplete>{error}{!native&&<p><a href={url} target="_blank" rel="noreferrer">Скачать исходный файл</a></p>}</div>;
  if(['docx','html','htm'].includes(type))return <div className={native?'bookcheef-native-text':'docx-content'} onClick={native?followChapter:undefined} onErrorCapture={handleImageError} dangerouslySetInnerHTML={{__html:html}}/>;
  return <div className="txt-content">{renderDocumentText(text)}</div>;
}
