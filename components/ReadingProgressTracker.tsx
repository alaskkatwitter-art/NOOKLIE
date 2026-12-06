'use client';
import { useEffect, useState } from 'react';

export default function ReadingProgressTracker({ chapterId, storyId }: { chapterId: string; storyId: string }) {
  const [status,setStatus]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    let account='';let enabled=false;let restoring=true;let alive=true;let last=Date.now();let visibleSeconds=0;let wasVisible=document.visibilityState==='visible';let latestPosition=0;
    let session = crypto.randomUUID();
    let activityDay = readingDay();
    let lastScheduled = '';
    let queue=Promise.resolve();let timer:ReturnType<typeof setTimeout>|undefined;
    const element=document.querySelector<HTMLElement>('.chapter-content');
    function position(){if(!element?.isConnected)return latestPosition;const rect=element.getBoundingClientRect();const distance=Math.max(1,element.offsetHeight-window.innerHeight+100);latestPosition=Math.min(1,Math.max(0,(100-rect.top)/distance));return latestPosition;}
    function readingDay() {
      return new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
    }
    function updateTime() {
      const now = Date.now();
      const today = readingDay();
      if (today !== activityDay) {
        activityDay = today;
        visibleSeconds = 0;
        session = crypto.randomUUID();
      }
      if (wasVisible) visibleSeconds += Math.min(10, Math.max(0, (now - last) / 1000));
      last = now;
      wasVisible = document.visibilityState === 'visible';
    }
    function save(){
      updateTime();if(!enabled||restoring||!account)return;
      const savedPosition = Math.round(position() * 10000);
      const seconds = Math.min(86400, Math.floor(visibleSeconds));
      const key = [session, savedPosition, seconds].join(':');
      if (key === lastScheduled) return;
      lastScheduled = key;
      const body = JSON.stringify({
        chapter_id: chapterId, story_id: storyId,
        percent: savedPosition / 100, position: savedPosition, read_seconds: seconds, read_session: session,
      });
      queue = queue.then(async () => {
        try {
          const response = await fetch('/api/reading-progress', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'X-Discovery-Account': account },
            body,
            keepalive: true,
          });
          if (!response.ok) throw new Error();
          if (alive) setStatus('Posição salva na sua conta.');
        } catch {
          if (lastScheduled === key) lastScheduled = '';
          if (alive) setStatus('Não foi possível sincronizar a posição. Tentaremos novamente.');
        }
      });
    }
    async function restore(){try{
      const response=await fetch(`/api/reading-progress?chapter=${encodeURIComponent(chapterId)}`,{cache:'no-store',signal:controller.signal});
      if(response.status===401){if(alive)setStatus('Entre para salvar seu progresso de leitura.');return;}
      if(!response.ok)throw new Error();const data=await response.json();if(controller.signal.aborted)return;account=data.account_id;enabled=true;
      if(data.progress?.position>0){
        await document.fonts.ready;
        if(controller.signal.aborted)return;
        const el=element;if(el){latestPosition=Math.min(1,data.progress.position/10000);const top=el.getBoundingClientRect().top+window.scrollY;const distance=Math.max(1,el.offsetHeight-window.innerHeight+100);window.scrollTo({top:top-100+distance*latestPosition,behavior:'instant'});}
      }
      if(alive)setStatus(data.progress?'Leitura retomada. Seu progresso será salvo.':'Seu progresso será salvo nesta conta.');
    }catch{if(!controller.signal.aborted&&alive)setStatus('Sincronização indisponível. Reabra o capítulo para tentar novamente.');}finally{restoring=false;}}
    void restore();
    function scroll(){
      if(restoring || timer) return;
      timer=setTimeout(()=>{timer=undefined;save();},2500);
    }
    function visibility(){updateTime();if(document.visibilityState==='hidden')save();}
    const interval=setInterval(()=>{updateTime();if(document.visibilityState==='visible')save();},10000);
    window.addEventListener('scroll',scroll,{passive:true});window.addEventListener('pagehide',save);document.addEventListener('visibilitychange',visibility);
    return()=>{alive=false;controller.abort();if(timer)clearTimeout(timer);clearInterval(interval);save();window.removeEventListener('scroll',scroll);window.removeEventListener('pagehide',save);document.removeEventListener('visibilitychange',visibility);};
  },[chapterId,storyId]);
  return <p role="status" className="my-4 text-xs leading-6 text-white/50">{status}</p>;
}
