import type {PointerEvent} from 'react';

// Keep pointer feedback local to the surface. Touch scrolling stays native.
function track(event:PointerEvent<HTMLElement>){
  if(event.pointerType!=='mouse'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const target=event.currentTarget;
  const rect=target.getBoundingClientRect();
  const x=(event.clientX-rect.left)/rect.width;
  const y=(event.clientY-rect.top)/rect.height;
  target.style.setProperty('--mx',String(x*2-1));
  target.style.setProperty('--my',String(y*2-1));
}
function reset(event:PointerEvent<HTMLElement>){
  event.currentTarget.style.removeProperty('--mx');
  event.currentTarget.style.removeProperty('--my');
}
export const depth={onPointerMove:track,onPointerLeave:reset,onPointerCancel:reset};
