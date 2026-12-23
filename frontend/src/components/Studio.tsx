import {ChevronDown} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {depth} from './depth';

const finishes=['Terracotta','Sage','Dusk'];
export function Studio(){
  const [tone,setTone]=useState(0);
  const [opened,setOpened]=useState(false);
  const story=useRef<HTMLDivElement>(null);
  const surface=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const root=story.current!,canvas=surface.current!;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    let cancelled=false,frame=0,x=0,previous=-1;
    let model:ReturnType<typeof import('./parcel').parcel>|undefined;
    function update(){
      frame=0;
      if(root.dataset.active!=='true'||motion.matches)return;
      const rect=root.getBoundingClientRect();
      const length=rect.height-root.firstElementChild!.clientHeight;
      const p=Math.min(1,Math.max(0,(12-rect.top)/Math.max(length*.92,1)));
      if(p===previous)return;
      previous=p;
      const t=Math.min(1,Math.max(0,(p-.32)/.59));
      const reveal=t*t*(3-2*t);
      root.style.setProperty('--rise',String(1-reveal));
      root.style.setProperty('--visible',String(Math.min(1,t*5)));
      setOpened(p>.85);
      model?.draw(p,x);
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(update)}
    function resize(){model?.resize();previous=-1;schedule()}
    function move(event:PointerEvent){
      if(event.pointerType!=='mouse'||previous===1)return;
      x=event.clientX/window.innerWidth*2-1;
      previous=-1;
      schedule();
    }
    function fallback(){root.dataset.active='off'}
    async function start(){
      if(motion.matches){fallback();return}
      try{
        const {parcel}=await import('./parcel');
        if(cancelled||motion.matches)return;
        model??=parcel(canvas);
        root.dataset.active='true';
        resize();
      }catch{fallback()}
    }
    const observer=new ResizeObserver(resize);
    observer.observe(canvas);
    canvas.addEventListener('webglcontextlost',fallback);
    motion.addEventListener('change',start);
    root.addEventListener('pointermove',move);
    window.addEventListener('scroll',schedule,{passive:true});
    window.addEventListener('resize',resize);
    start();
    return ()=>{
      cancelled=true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      motion.removeEventListener('change',start);
      canvas.removeEventListener('webglcontextlost',fallback);
      root.removeEventListener('pointermove',move);
      window.removeEventListener('scroll',schedule);
      window.removeEventListener('resize',resize);
      model?.dispose();
    };
  },[]);
  function unwrap(){
    const root=story.current!;
    const length=root.offsetHeight-root.firstElementChild!.clientHeight;
    window.scrollBy({top:root.getBoundingClientRect().top-12+(opened?0:length*.94),behavior:'smooth'});
  }
  return <div className="unboxing" data-active="loading" ref={story}><section className="campaign atelier" data-tone={tone} {...depth}>
    <div className="campaign-copy">
      <span className="kicker"><span/>Personalised 3D gifts</span>
      <h1>Your moments,<br/><em>in miniature.</em></h1>
      <p>Turn a favourite photo into a custom figurine, or pick a ready-made gift for someone special.</p>
      <div className="actions">
        <a className="primary" href="#collections/custom">Custom 3D <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></a>
        <a href="#collections/vault">Ready-made Gifts</a>
      </div>
      <button className="unwrap" onClick={unwrap}><ChevronDown size={17} style={{transform:opened?'rotate(180deg)':''}}/>{opened?'Wrap again':'Scroll to unwrap'}</button>
    </div>
    <div className="mini-stage">
      <div className="alcove" aria-hidden="true"><i/></div>
      <div className="dais" aria-hidden="true"/>
      <div className="portrait">
        <img fetchPriority="high" draggable={false} alt="Miniature couple in a cream kurta and red sari on a wooden base" src="/portrait.webp"/>
      </div>
      <img className="box-poster" src="/gift-box.webp" alt="" fetchPriority="high"/>
      <canvas ref={surface} className="parcel" aria-hidden="true"/>
      <div className="ornaments" aria-hidden="true">
        <i/><i/><i/>
        <svg viewBox="0 0 48 60"><path d="M24 0C25 23 29 29 48 30C29 31 25 37 24 60C23 37 19 31 0 30C19 29 23 23 24 0Z"/></svg>
      </div>
      <div className="lighting" role="group" aria-label="Studio backdrop">
        {finishes.map((name,i)=><button key={name} title={name+' backdrop'} aria-label={name+' backdrop'} aria-pressed={tone===i} onClick={()=>setTone(i)}/>)}
      </div>
    </div>
  </section></div>;
}
