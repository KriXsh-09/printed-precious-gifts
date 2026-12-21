import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export function PrivatePhoto({path}:{path:string}) {
  const [url,setUrl]=useState('');
  useEffect(()=>{
    let active=true;
    let object='';
    api('photos/'+encodeURIComponent(path.split('/').pop()!))
      .then(r=>r.blob()).then(blob=>{
        if (active) {
          object=URL.createObjectURL(blob);
          setUrl(object);
        }
      }).catch(()=>{if(active)setUrl('error')});
    return ()=>{active=false;if(object) URL.revokeObjectURL(object)};
  },[path]);
  if (!url || url==='error') return <small>{url?'Private preview unavailable':'Loading private preview…'}</small>;
  return <img className="private-preview" src={url} alt="Your reference photo"/>;
}
