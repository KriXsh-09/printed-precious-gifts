import { available } from '../lib/pricing';
import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, ChevronLeft, ImagePlus, PackageCheck, Search, Truck, X } from 'lucide-react';
import type { Product } from '../App';

const groups: Record<string,string> = { divine:'Divine Statues', couples:'Couples', singles:'Singles', vault:'Vault' };
import { ready,options,type Size } from '../lib/pricing';
const group = (p: Product) => ready(p) ? 'vault' : p.collection_id;
const money = new Intl.NumberFormat('en-IN',{ style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2 });
const startingPrice = (p: Product) => ready(p) ? p.price : Math.min(...options(p).map(o => o.price));

export function ProductImage({src,alt,className = ''}:{src:string;alt:string;className?:string}) {
  const tile = src.match(/^\/collection\.webp#(divine|couples|singles|vault)$/);
  if (tile) return <span role="img" aria-label={alt} className={className+' tile tile-'+tile[1]} />;
  return <img loading="lazy" src={src} alt={alt} className={className} onError={e => {e.currentTarget.src='/sample.png'}} />;
}

export function Shop({products,category,loading}:{products:Product[];category:string;loading:boolean}) {
  const [search,setSearch] = useState('');
  const [sort,setSort] = useState('featured');
  const items = products.filter(p => (!category || group(p) === category) &&
    (p.title+' '+groups[group(p)]+' '+p.description).toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a,b) => sort === 'featured' ? Number(b.is_popular)-Number(a.is_popular) :
      (startingPrice(a)-startingPrice(b)) * (sort==='low' ? 1 : -1));
  return <div className="store">
    {!category && <section className="campaign">
      <div className="campaign-copy">
        <span className="kicker"><span/> Personalized 3D gifts</span>
        <h1>Your moments,<br/><em>in miniature.</em></h1>
        <p>Turn a favourite photo into a custom figurine, or pick a ready-made gift from the Vault.</p>
        <div className="actions"><a className="primary" href="#collection">Shop the collection <ArrowRight size={19}/></a>
          <a href="#how">How it works</a></div>
      </div>
      <img className="campaign-art" fetchPriority="high" alt="Miniature couple on a wooden base" src="/keepsakes.webp"/>
    </section>}
    <section id="collection" className="browse">
      <div className="shop-heading">
        <h2>{category ? groups[category] : 'Shop the collection'}</h2>
        <div className="shop-tools">
          <label><Search size={17}/><input type="search" aria-label="Search gifts" placeholder="Search gifts" value={search} onChange={e=>setSearch(e.target.value)}/></label>
          <select aria-label="Sort gifts" value={sort} onChange={e=>setSort(e.target.value)}><option value="featured">Featured</option><option value="low">Price ↑</option><option value="high">Price ↓</option></select>
        </div>
      </div>
      <nav aria-label="Categories" className="categories">
        {Object.entries({'':'All gifts',...groups}).map(([id,name])=><a key={id} aria-current={category===id?'page':undefined} href={id?'#collections/'+id:'#collection'}>{name}</a>)}
      </nav>
      <div className="gift-grid">
        {items.map(p=><a key={p.id} className="gift-card" href={'#product/'+p.id}>
          <div><ProductImage src={p.image} alt={p.title}/><span className="go"><ArrowUpRight size={19}/></span></div>
          <small>{groups[group(p)]} · {ready(p)?'Ready-made':'Custom'}</small>
          <h3>{p.title}</h3><p>{!available(p)&&'Unavailable · '}{!ready(p)&&'From '}{money.format(startingPrice(p))}</p>
        </a>)}
      </div>
      {!items.length && <p role="status">{loading?'Loading gifts…':'No matching gifts. Try another category or search.'}</p>}
    </section>
    <section id="how" className="how">
      <h2>How it works</h2>
      <div><ImagePlus/><h3>Choose your photo</h3><p>Pick a size and upload a clear reference for Divine Statues, Couples or Singles. Vault gifts skip this step.</p></div>
      <div><PackageCheck/><h3>Made for you</h3><p>Allow 2–4 business days for modelling, printing and finishing a custom piece.</p></div>
      <div><Truck/><h3>On its way</h3><p>Shipping within India usually takes 3–5 business days after dispatch. <a href="#support/shipping">Shipping policy</a></p></div>
    </section>
  </div>;
}

export function ProductPage({product:p,choose,loading}:{product?:Product;choose:(p:Product,size:Size)=>void;loading:boolean}) {
  const [active,setActive]=useState(0);
  const [size,setSize]=useState(0);
  const [zoom,setZoom]=useState(false);
  useEffect(()=>{
    const previous=document.title;
    if(p) document.title=p.title+' | Giftworld';
    return ()=>{document.title=previous};
  },[p]);
  if(!p) return <section className="browse"><p>{loading?'Loading…':'This product is unavailable.'}</p><a href="#collection">Browse gifts</a></section>;
  const gallery = p.images?.length?p.images:[p.image];
  const variant=options(p)[size];
  const custom=!ready(p);
  return <div className="store detail">
    <a className="back" href={'#collections/'+group(p)}><ChevronLeft size={17}/>{groups[group(p)]}</a>
    <section className="detail-grid">
      <div>
        <button className="main-photo" aria-label="Enlarge product image" onClick={()=>setZoom(true)}>
          <ProductImage src={gallery[active]||p.image} alt={p.title}/>
        </button>
        {gallery.length>1 && <div className="thumbs">{gallery.map((url,i)=><button key={i} aria-pressed={active===i} onClick={()=>setActive(i)}><ProductImage src={url} alt={'View '+(i+1)}/></button>)}</div>}
        {zoom && <dialog className="lightbox" ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>setZoom(false)} onClick={()=>setZoom(false)}>
          <button autoFocus aria-label="Close image"><X/></button><ProductImage src={gallery[active]} alt={p.title}/>
        </dialog>}
      </div>
      <div className="details">
        <span className="kicker">{custom?'Made to order':'Ready-made · Vault'}</span>
        <h1>{p.title}</h1>
        <strong aria-live="polite">{money.format(custom?variant.price:p.price)}</strong>
        <p>{p.description}</p>
        {custom && <><h3>Choose a height</h3><div className="size-options">{options(p).map((o,i)=>
          <button key={o.size} aria-pressed={size===i} onClick={()=>setSize(i)}>{o.size}<small>{money.format(o.price)}</small></button>)}</div>
          <p>Use a clear, well-lit reference photo. JPEG, PNG or WebP, up to 5 MB.</p></>}
        <button className="primary" disabled={!available(p)} onClick={()=>choose(p,variant.size)}>{!available(p)?'Currently unavailable':custom?'Customize with a photo':'Add to cart'} <ArrowRight size={18}/></button>
        <div className="eta"><Truck size={20}/>Estimated delivery in India · {custom?'5–9':'3–5'} business days{!custom?' after dispatch':''}</div>
        <a href="#support/shipping">Shipping and replacement policy</a>
      </div>
    </section>
  </div>;
}
