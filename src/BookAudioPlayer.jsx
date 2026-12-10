import React,{useEffect,useMemo,useRef,useState} from 'react';
import {supabase} from './supabase';
import {Headphones,RefreshCw,LoaderCircle,Volume2,CheckCircle2,Play,Pause,SkipBack,SkipForward} from 'lucide-react';

function parseChapters(markdown,title,interactiveContent){
  const nodes=Array.isArray(interactiveContent?.nodes)?interactiveContent.nodes:[];
  if(nodes.length){
    return nodes.map((node,index)=>{
      const choices=Array.isArray(node.choices)?node.choices.map(choice=>choice?.label).filter(Boolean):[];
      const text=[String(node.text||'').trim(),choices.length?'Варианты выбора: '+choices.join('. ')+'.':''].filter(Boolean).join('\n\n');
      return {title:String(node.title||`Сцена ${index+1}`),text};
    }).filter(chapter=>chapter.text);
  }
  const source=String(markdown||'').replace(/\r\n?/g,'\n').trim();
  const headings=[...source.matchAll(/^##\s+(.+)$/gm)];
  if(!headings.length){
    const text=source.replace(/^#\s+[^\n]+\n*/,'').trim();
    return text?[{title:title||'Полная книга',text}]:[];
  }
  const result=[];
  const first=headings[0].index??0;
  const intro=source.slice(0,first).replace(/^#\s+[^\n]+\n*/,'').trim();
  if(intro.length>80)result.push({title:'Вступление',text:intro});
  headings.forEach((heading,i)=>{
    const start=(heading.index??0)+heading[0].length;
    const end=i+1<headings.length?(headings[i+1].index??source.length):source.length;
    const text=source.slice(start,end).trim();
    if(text)result.push({title:heading[1].trim(),text});
  });
  return result;
}
const VOICE_OPTIONS=[
  ['Achernar','мягкий'],['Achird','дружелюбный'],['Algenib','слегка хрипловатый'],['Algieba','бархатистый'],['Alnilam','уверенный'],['Aoede','лёгкий'],['Autonoe','яркий'],['Callirrhoe','разговорный'],['Charon','информативный'],['Despina','плавный'],['Enceladus','с придыханием'],['Erinome','чёткий'],['Fenrir','энергичный'],['Gacrux','зрелый'],['Iapetus','ясный'],['Kore','собранный'],['Laomedeia','бодрый'],['Leda','мягкий молодой'],['Orus','твёрдый'],['Puck','живой'],['Pulcherrima','выразительный'],['Rasalgethi','дикторский'],['Sadachbia','эмоциональный'],['Sadaltager','рассудительный'],['Schedar','ровный'],['Sulafat','тёплый'],['Umbriel','естественный'],['Vindemiatrix','нежный'],['Zephyr','светлый'],['Zubenelgenubi','современный']
];
function profileKey(value){return String(value||'').toLocaleLowerCase('ru-RU').replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
function durationLabel(value){
  const seconds=Math.max(0,Math.round(Number(value)||0));
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}

export default function BookAudioPlayer({book,allowGeneration=false}){
  const chapters=useMemo(()=>parseChapters(book?.book_content,book?.title,book?.interactive_content),[book?.book_content,book?.title,book?.interactive_content]);
  const [audioChapters,setAudioChapters]=useState([]);
  const [selectedIndex,setSelectedIndex]=useState(null);
  const [audioUrl,setAudioUrl]=useState('');
  const [loading,setLoading]=useState(true);
  const [urlLoading,setUrlLoading]=useState(false);
  const [generating,setGenerating]=useState(false);
  const [progress,setProgress]=useState({done:0,total:0,title:''});
  const [error,setError]=useState('');
  const [playingAll,setPlayingAll]=useState(false);
  const [voiceSettings,setVoiceSettings]=useState({voice_mode:'auto_multi',narrator_voice:'Charon',style_prompt:''});
  const [speakerProfiles,setSpeakerProfiles]=useState({});
  const [newSpeakerName,setNewSpeakerName]=useState('');
  const [profilesSaving,setProfilesSaving]=useState(false);
  const [profilesSaved,setProfilesSaved]=useState(false);
  const [previewingVoice,setPreviewingVoice]=useState('');
  const [previewAudioUrl,setPreviewAudioUrl]=useState('');
  const [previewAudioLabel,setPreviewAudioLabel]=useState('');
  const [voiceSettingsLoading,setVoiceSettingsLoading]=useState(false);
  const audioRef=useRef(null);
  const [currentTime,setCurrentTime]=useState(0);
  const [duration,setDuration]=useState(0);
  const [isPlaying,setIsPlaying]=useState(false);
  const formatTime=value=>{const n=Math.max(0,Math.floor(Number(value)||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');};
  function seekAudio(value){if(!audioRef.current)return;const next=Math.max(0,Math.min(Number(value)||0,duration||0));audioRef.current.currentTime=next;setCurrentTime(next);}

  async function reload(){
    if(!supabase||!book?.id){setAudioChapters([]);setLoading(false);return;}
    setLoading(true);
    const {data,error:loadError}=await supabase.from('book_audio_chapters')
      .select('id,chapter_index,chapter_title,storage_path,duration_seconds,voice_name,model,content_hash')
      .eq('book_id',book.id).order('chapter_index');
    if(loadError){setError('Не удалось загрузить аудиоверсии.');setAudioChapters([]);}
    else{
      const rows=data||[];
      setAudioChapters(rows);
      setSelectedIndex(previous=>rows.some(x=>x.chapter_index===previous)?previous:(rows[0]?.chapter_index??null));
    }
    const {data:settingsRow}=await supabase.from('book_audio_settings').select('speaker_profiles').eq('book_id',book.id).maybeSingle();
    if(settingsRow?.speaker_profiles&&typeof settingsRow.speaker_profiles==='object')setSpeakerProfiles(settingsRow.speaker_profiles);
    setLoading(false);
  }

  useEffect(()=>{setError('');setAudioUrl('');setSelectedIndex(null);setPlayingAll(false);reload();},[book?.id]);

  useEffect(()=>{
    if(!allowGeneration||!supabase||!book?.id)return;
    let active=true;
    setVoiceSettingsLoading(true);
    supabase.from('book_audio_settings')
      .select('voice_mode,narrator_voice,style_prompt,speaker_profiles')
      .eq('book_id',book.id).maybeSingle()
      .then(({data,error:settingsError})=>{
        if(!active)return;
        if(settingsError){
          setError('Не удалось загрузить настройки голосов. Проверь миграцию многоголосой озвучки.');
        }else if(data){
          setVoiceSettings({
            voice_mode:data.voice_mode==='single'?'single':'auto_multi',
            narrator_voice:data.narrator_voice||'Charon',
            style_prompt:data.style_prompt||''
          });
          setSpeakerProfiles(data.speaker_profiles&&typeof data.speaker_profiles==='object'?data.speaker_profiles:{});
        }else{
          setVoiceSettings({voice_mode:'auto_multi',narrator_voice:'Charon',style_prompt:''});
          setSpeakerProfiles({});
        }
        setVoiceSettingsLoading(false);
      });
    return()=>{active=false;};
  },[book?.id,allowGeneration]);


  useEffect(()=>{
    let active=true;
    async function resolveUrl(){
      const item=audioChapters.find(x=>x.chapter_index===selectedIndex);
      if(!item||!supabase){setAudioUrl('');return;}
      setUrlLoading(true);
      const {data,error:urlError}=await supabase.storage.from('book-audio').createSignedUrl(item.storage_path,3600);
      if(active){
        setAudioUrl(urlError?'':data?.signedUrl||'');
        if(urlError)setError('Не удалось открыть аудиофайл. Проверь доступ к книге.');
        setUrlLoading(false);
      }
    }
    resolveUrl();
    return()=>{active=false;};
  },[audioChapters,selectedIndex]);

  useEffect(()=>{
    if(!playingAll||!audioUrl||!audioRef.current)return;
    audioRef.current.play().catch(()=>setPlayingAll(false));
  },[playingAll,audioUrl]);

  function playWholeBook(){
    if(!audioChapters.length)return;
    setError('');
    setPlayingAll(true);
    setSelectedIndex(audioChapters[0].chapter_index);
  }

  function handleTrackEnded(){
    // Обычная аудиокнига автоматически переходит к следующей готовой главе,
    // даже если читатель запустил текущую главу отдельно.
    // Для интерактивных книг сохраняем прежнее поведение: переход только
    // в режиме «Вся книга», без вмешательства в выбор сюжетных сцен.
    if(book?.is_interactive&&!playingAll)return;
    const currentPosition=audioChapters.findIndex(item=>item.chapter_index===selectedIndex);
    const next=audioChapters[currentPosition+1];
    if(next){
      setPlayingAll(true);
      setSelectedIndex(next.chapter_index);
    }else setPlayingAll(false);
  }

  async function generateAll(){
    if(!supabase||!allowGeneration||generating)return;
    setGenerating(true);setError('');
    const total=chapters.length;
    setProgress({done:0,total,title:''});
    try{
      const {error:settingsError}=await supabase.from('book_audio_settings').upsert({
        book_id:book.id,
        voice_mode:voiceSettings.voice_mode,
        narrator_voice:voiceSettings.narrator_voice,
        style_prompt:voiceSettings.style_prompt.trim().slice(0,500),
        speaker_profiles:speakerProfiles,
        updated_at:new Date().toISOString()
      },{onConflict:'book_id'});
      if(settingsError)throw new Error('Не удалось сохранить настройки голосов: '+settingsError.message);
      for(let i=0;i<chapters.length;i++){
        setProgress({done:i,total,title:chapters[i].title});
        const {data,error:invokeError}=await supabase.functions.invoke('book-audio',{
          body:{book_id:book.id,chapter_index:i+1}
        });
        if(invokeError)throw new Error(invokeError.message||'Ошибка вызова генератора');
        if(data?.error)throw new Error(data.error);
        await reload();
        setProgress({done:i+1,total,title:chapters[i].title});
      }
      await reload();
    }catch(e){
      setError(e?.message||'Не удалось создать аудиокнигу. Можно продолжить после устранения ошибки.');
    }finally{setGenerating(false);}
  }

  async function previewVoice(voice,style='',label='Голос'){
    if(!supabase||!allowGeneration||previewingVoice)return;
    setPreviewingVoice(voice);setError('');setPreviewAudioLabel(label);
    try{
      const {data,error:invokeError}=await supabase.functions.invoke('book-audio',{
        body:{action:'preview_voice',voice,style,text:'Здравствуйте! Это короткий пример художественной озвучки на русском языке. Послушайте тембр, интонацию и чёткость произношения.'}
      });
      if(invokeError)throw new Error(invokeError.message||'Не удалось запросить образец голоса');
      if(data?.error)throw new Error(data.error);
      if(!data?.audio_base64)throw new Error('Сервис не вернул аудиофайл образца');
      const binary=atob(data.audio_base64);
      const bytes=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
      const url=URL.createObjectURL(new Blob([bytes],{type:data.mime_type||'audio/wav'}));
      setPreviewAudioUrl(previous=>{if(previous)URL.revokeObjectURL(previous);return url;});
      setPreviewAudioLabel(label+' · '+data.voice+' · '+data.model);
    }catch(e){setError(e?.message||'Не удалось создать образец голоса');}
    finally{setPreviewingVoice('');}
  }

  async function saveSpeakerProfiles(){
    if(!supabase||!allowGeneration||profilesSaving)return;
    setProfilesSaving(true);setProfilesSaved(false);setError('');
    const {error:saveError}=await supabase.from('book_audio_settings').upsert({
      book_id:book.id,voice_mode:voiceSettings.voice_mode,narrator_voice:voiceSettings.narrator_voice,
      style_prompt:voiceSettings.style_prompt.trim().slice(0,500),speaker_profiles:speakerProfiles,
      updated_at:new Date().toISOString()
    },{onConflict:'book_id'});
    if(saveError)setError('Не удалось сохранить голоса персонажей: '+saveError.message);
    else setProfilesSaved(true);
    setProfilesSaving(false);
  }
  function addSpeakerProfile(){
    const name=newSpeakerName.trim();const key=profileKey(name);
    if(!key)return;
    setSpeakerProfiles(current=>({...current,[key]:{name,voice:'Sulafat',style:'Естественная выразительная речь',locked:true}}));
    setNewSpeakerName('');setProfilesSaved(false);
  }

  const readyCount=audioChapters.length;
  const selected=audioChapters.find(x=>x.chapter_index===selectedIndex);
  if(!readyCount&&!allowGeneration)return null;
  if(!chapters.length&&!readyCount)return null;

  return <section className="book-audio-panel book-audio-compact" aria-label="Аудиокнига">
    {readyCount>0?<div className="book-audio-controls">
      <label className="book-audio-select-label" aria-label="Выбрать главу">
        <select value={selectedIndex??''} onChange={e=>{setPlayingAll(false);setSelectedIndex(Number(e.target.value));}}>
          {audioChapters.map(item=><option key={item.id} value={item.chapter_index}>{item.chapter_index}. {item.chapter_title}</option>)}
        </select>
      </label>
      <button type="button" className="ghost book-audio-play-all" onClick={playingAll?()=>{setPlayingAll(false);audioRef.current?.pause();}:playWholeBook} disabled={!audioChapters.length||urlLoading}>
        {playingAll?'Стоп':'Вся книга'}
      </button>
      {urlLoading?<span className="book-audio-loading"><LoaderCircle size={16}/></span>:audioUrl?<div className="book-audio-custom-player">
        <audio ref={audioRef} preload="metadata" src={audioUrl} onLoadedMetadata={e=>{setDuration(Number.isFinite(e.currentTarget.duration)?e.currentTarget.duration:0);setCurrentTime(e.currentTarget.currentTime||0);}} onTimeUpdate={e=>setCurrentTime(e.currentTarget.currentTime||0)} onPlay={()=>setIsPlaying(true)} onPause={()=>setIsPlaying(false)} onEnded={()=>{setIsPlaying(false);setCurrentTime(0);handleTrackEnded();}} className="book-audio-element">Ваш браузер не поддерживает аудиоплеер.</audio>
        <button type="button" className="book-audio-main-play" aria-label={isPlaying?'Пауза':'Воспроизвести'} onClick={()=>{const audio=audioRef.current;if(!audio)return;if(audio.paused)audio.play().catch(()=>setIsPlaying(false));else audio.pause();}}>{isPlaying?<Pause size={19} fill="currentColor"/>:<Play size={19} fill="currentColor"/>}</button>
        <div className="book-audio-timeline">
          <div className="book-audio-time-row"><span>{formatTime(currentTime)}</span><span>{formatTime(duration)}</span></div>
          <input className="book-audio-seek" type="range" min="0" max={duration||0} step="0.1" value={Math.min(currentTime,duration||0)} style={{'--audio-progress':(duration?currentTime/duration*100:0)+'%'}} aria-label="Позиция воспроизведения" onChange={e=>seekAudio(e.target.value)} disabled={!duration}/>
        </div>
        <button type="button" className="book-audio-skip" aria-label="Назад на 10 секунд" onClick={()=>seekAudio(currentTime-10)}><SkipBack size={17}/><small>10</small></button>
        <button type="button" className="book-audio-skip" aria-label="Вперёд на 10 секунд" onClick={()=>seekAudio(currentTime+10)}><SkipForward size={17}/><small>10</small></button>
      </div>:null}
      {selected?.voice_name?<small className="book-audio-voice-cast">Голоса главы: {selected.voice_name}</small>:null}
    </div>:null}
    {allowGeneration&&chapters.length>0?<div className="book-audio-admin">
      <div className="book-audio-voice-settings">
        <h3>Голоса аудиокниги</h3>
        <label>Режим озвучки
          <select value={voiceSettings.voice_mode} disabled={generating||voiceSettingsLoading} onChange={e=>setVoiceSettings(v=>({...v,voice_mode:e.target.value}))}>
            <option value="auto_multi">Многоголосая — ИИ распределяет роли</option>
            <option value="single">Один голос на всю книгу</option>
          </select>
        </label>
        <label>Голос рассказчика
          <select value={voiceSettings.narrator_voice} disabled={generating||voiceSettingsLoading} onChange={e=>setVoiceSettings(v=>({...v,narrator_voice:e.target.value}))}>
            <option value="Achernar">Achernar — мягкий</option>
            <option value="Achird">Achird — дружелюбный</option>
            <option value="Algenib">Algenib — слегка хрипловатый</option>
            <option value="Algieba">Algieba — бархатистый</option>
            <option value="Alnilam">Alnilam — уверенный</option>
            <option value="Aoede">Aoede — лёгкий</option>
            <option value="Autonoe">Autonoe — яркий</option>
            <option value="Callirrhoe">Callirrhoe — разговорный</option>
            <option value="Charon">Charon — информативный</option>
            <option value="Despina">Despina — плавный</option>
            <option value="Enceladus">Enceladus — мягкий, с придыханием</option>
            <option value="Erinome">Erinome — чёткий</option>
            <option value="Fenrir">Fenrir — энергичный</option>
            <option value="Gacrux">Gacrux — зрелый</option>
            <option value="Iapetus">Iapetus — ясный</option>
            <option value="Kore">Kore — собранный</option>
            <option value="Laomedeia">Laomedeia — бодрый</option>
            <option value="Leda">Leda — молодой по звучанию</option>
            <option value="Orus">Orus — твёрдый</option>
            <option value="Puck">Puck — живой</option>
            <option value="Pulcherrima">Pulcherrima — выразительный</option>
            <option value="Rasalgethi">Rasalgethi — выразительный дикторский</option>
            <option value="Sadachbia">Sadachbia — оживлённый</option>
            <option value="Sadaltager">Sadaltager — рассудительный</option>
            <option value="Schedar">Schedar — ровный</option>
            <option value="Sulafat">Sulafat — тёплый</option>
            <option value="Umbriel">Umbriel — непринуждённый</option>
            <option value="Vindemiatrix">Vindemiatrix — нежный</option>
            <option value="Zephyr">Zephyr — светлый</option>
            <option value="Zubenelgenubi">Zubenelgenubi — современный разговорный</option>
          </select>
        </label>
        <button type="button" className="ghost" onClick={()=>previewVoice(voiceSettings.narrator_voice,voiceSettings.style_prompt,'Рассказчик')} disabled={!!previewingVoice||voiceSettingsLoading}>{previewingVoice===voiceSettings.narrator_voice?'Создаём образец…':'Прослушать голос рассказчика'}</button>
        <label>Подача и подсказки по произношению
          <textarea rows="2" maxLength="500" value={voiceSettings.style_prompt} disabled={generating||voiceSettingsLoading} onChange={e=>setVoiceSettings(v=>({...v,style_prompt:e.target.value}))} placeholder="Например: спокойная сказочная подача; имя «Аэлита» произносить с ударением на «э»…"/>
        </label>
        <small>{voiceSettings.voice_mode==='auto_multi'?'ИИ определит рассказчика и персонажей, сохранит их голоса на протяжении книги и подберёт тембр по жанру и характеру.':'Весь текст будет прочитан выбранным голосом.'} Используются только бесплатные модели Gemini; при исчерпании квоты генерация остановится и продолжится позже.</small>
        {voiceSettings.voice_mode==='auto_multi'?<div className="book-audio-speaker-profiles" style={{marginTop:16,paddingTop:14,borderTop:'1px solid var(--border-color, #ddd)'}}>
          <h4 style={{margin:'0 0 8px'}}>Постоянные голоса персонажей</h4>
          <p style={{margin:'0 0 12px',fontSize:13,opacity:.8}}>Закрепи голос и манеру речи за героем. Имя должно совпадать с тем, как персонаж назван в книге. Настройки сохраняются отдельно для каждой книги.</p>
          {Object.entries(speakerProfiles).map(([key,profile])=><div key={key} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:8,alignItems:'center',marginBottom:8}}>
            <strong style={{fontSize:13,overflowWrap:'anywhere'}}>{profile.name||key}</strong>
            <select aria-label={'Голос персонажа '+(profile.name||key)} value={profile.voice||'Sulafat'} disabled={generating||voiceSettingsLoading} onChange={e=>{setSpeakerProfiles(v=>({...v,[key]:{...profile,voice:e.target.value,locked:true}}));setProfilesSaved(false);}}>{VOICE_OPTIONS.map(([voice,description])=><option key={voice} value={voice}>{voice} — {description}</option>)}</select>
            <input aria-label={'Стиль речи '+(profile.name||key)} value={profile.style||''} maxLength={240} disabled={generating||voiceSettingsLoading} onChange={e=>{setSpeakerProfiles(v=>({...v,[key]:{...profile,style:e.target.value,locked:true}}));setProfilesSaved(false);}} placeholder="Темп, интонация, эмоция" />
            <button type="button" className="ghost" onClick={()=>previewVoice(profile.voice||'Sulafat',profile.style||'',profile.name||key)} disabled={!!previewingVoice||generating||voiceSettingsLoading}>{previewingVoice===(profile.voice||'Sulafat')?'…':'Прослушать'}</button>
            <button type="button" className="ghost" disabled={generating||voiceSettingsLoading} onClick={()=>{setSpeakerProfiles(v=>{const next={...v};delete next[key];return next;});setProfilesSaved(false);}} aria-label={'Удалить профиль '+(profile.name||key)}>Удалить</button>
          </div>)}
          <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:10}}>
            <input value={newSpeakerName} onChange={e=>setNewSpeakerName(e.target.value)} maxLength={60} placeholder="Имя персонажа для закрепления" aria-label="Имя нового персонажа" />
            <button type="button" className="ghost" onClick={addSpeakerProfile} disabled={!newSpeakerName.trim()||generating}>Добавить персонажа</button>
            <button type="button" className="ghost" onClick={saveSpeakerProfiles} disabled={generating||profilesSaving||voiceSettingsLoading}>{profilesSaving?'Сохраняем…':'Сохранить голоса'}</button>
            {profilesSaved?<span role="status" style={{alignSelf:'center',fontSize:13}}>Сохранено</span>:null}
          </div>
        </div>:null}
      </div>
      {previewAudioUrl?<div className="book-audio-preview" style={{margin:'12px 0',padding:12,border:'1px solid var(--border-color, #ddd)',borderRadius:12}}>
        <div style={{fontSize:13,marginBottom:8}}>Образец: {previewAudioLabel}</div>
        <audio controls preload="none" src={previewAudioUrl} className="book-audio-preview-element"/>
      </div>:null}
      <button type="button" className="primary" onClick={generateAll} disabled={generating||voiceSettingsLoading}>
        {generating?<><LoaderCircle size={16} className="spin"/> Озвучиваем {progress.done}/{progress.total}</>:<><RefreshCw size={16}/> {readyCount?'Продолжить озвучку':'Создать аудиокнигу'}</>}
      </button>
      {generating?<div className="book-audio-progress"><div style={{width:(progress.total?progress.done/progress.total*100:0)+'%'}}/><span>{progress.title||'Подготовка…'}</span></div>:null}
    </div>:null}
    {error?<p className="book-audio-error" role="alert">{error}</p>:null}
  </section>;
}
