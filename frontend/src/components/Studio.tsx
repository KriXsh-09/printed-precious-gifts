import {useState} from 'react';
import {depth} from './depth';

const finishes=['Terracotta','Sage','Dusk'];
export function Studio(){
  const [tone,setTone]=useState(0);
  return <section className="campaign atelier" data-tone={tone} {...depth}>
    <div className="campaign-copy">
      <span className="kicker"><span/>Personalised 3D gifts</span>
      <h1>Your moments,<br/><em>in miniature.</em></h1>
      <p>Turn a favourite photo into a custom figurine, or pick a ready-made gift for someone special.</p>
      <div className="actions">
        <a className="primary" href="#collections/custom">Custom 3D <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></a>
        <a href="#collections/vault">Ready-made Gifts</a>
      </div>
    </div>
    <div className="mini-stage">
      <div className="alcove" aria-hidden="true"><i/></div>
      <div className="dais" aria-hidden="true"/>
      <div className="portrait">
        <img fetchPriority="high" draggable={false} alt="Miniature couple in a cream kurta and red sari on a wooden base" src="/portrait.webp"/>
      </div>
      <div className="ornaments" aria-hidden="true">
        <i/><i/><i/>
        <svg viewBox="0 0 48 60"><path d="M24 0C25 23 29 29 48 30C29 31 25 37 24 60C23 37 19 31 0 30C19 29 23 23 24 0Z"/></svg>
      </div>
      <div className="lighting" role="group" aria-label="Studio backdrop">
        {finishes.map((name,i)=><button key={name} title={name+' backdrop'} aria-label={name+' backdrop'} aria-pressed={tone===i} onClick={()=>setTone(i)}/>)}
      </div>
    </div>
  </section>;
}
