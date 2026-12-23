import { ArrowUpRight, ChevronLeft } from 'lucide-react';
import {collections,portrait} from '../lib/collections';

export function Directory({category}:{category:string}) {
  const root=category.split('-')[0];
  if(category && category!=='custom') return <div className="trail">
    <a href={category==='vault'?'#':'#collections/custom'}><ChevronLeft size={16}/>{category==='vault'?'Home':'Custom 3D'}</a>
    {portrait(root)&&<nav className="categories" aria-label="Statue style">
      {['-half',''].map(suffix=><a key={suffix} href={'#collections/'+root+suffix} aria-current={root+suffix===category?'page':undefined}>{suffix?'Half Statue':'Full Statue'}</a>)}
    </nav>}
  </div>;
  return <section className="directory">
    <div className="kicker"><span/>Custom 3D</div>
    <h2>Who are you creating for?</h2>
    <div className="portraits">
      {collections.slice(0,2).map(({id,label})=><article key={id}>
        <div><h3>{label}</h3>
          <a href={'#collections/'+id+'-half'}>Half Statue <ArrowUpRight/></a>
          <a href={'#collections/'+id}>Full Statue <ArrowUpRight/></a>
        </div>
        <span className={'tile tile-'+id}/>
      </article>)}
    </div>
    <h3>More ways to personalise</h3>
    <nav aria-label="Custom 3D collections">
      {collections.slice(2).map(({id,label})=><a key={id} href={'#collections/'+id}>
        <span>{label}<small>Explore <ArrowUpRight/></small></span>
        <img src={'/gifts/'+id+'.webp'} loading="lazy" alt=""/>
      </a>)}
    </nav>
  </section>
}
