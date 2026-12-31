import {useState,useEffect} from 'react';
import {BookMarkArt} from './Logo';
import './Opening.css';

export function Opening(){
  const [open,setOpen] = useState(()=>{
    if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    try {return !sessionStorage.getItem('chitrayan.intro.v1')} catch {return true}
  });
  useEffect(()=>{
    if(!open) return;
    try {sessionStorage.setItem('chitrayan.intro.v1','1')} catch { /* Private browser */ }
    const timer = window.setTimeout(()=>setOpen(false),2300);
    const skip=(e:KeyboardEvent)=>{if(e.key==='Escape'||e.key==='Tab')setOpen(false)};
    window.addEventListener('keydown',skip);
    return ()=>{window.clearTimeout(timer);window.removeEventListener('keydown',skip)};
  },[open]);
  return <>
    <button className="replay-intro" onClick={()=>setOpen(true)}>↻ Replay intro</button>
    {open && <div className="opening">
      <div className="dawn"><BookMarkArt/><strong>Chitrayan</strong><span lang="hi">चित्रायन</span></div>
      <button onClick={()=>setOpen(false)}>Skip intro →</button>
    </div>}
  </>;
}
