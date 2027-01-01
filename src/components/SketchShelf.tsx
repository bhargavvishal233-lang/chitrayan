import {useState} from 'react';
import {HERO_SCENES, type SceneItem} from '../data/books';
import {SceneStrip} from './SceneStrip';

const sketches: SceneItem[] = [
  ['A question','जामवंत का प्रश्न','Jamvant at sunset, one paw outstretched','/art/gallery-jamvant-portrait.webp'],
  ['The shoreline','सागर तट पर चिंतन','Elder Jamvant beside young Hanuman overlooking the restless waves','/art/library-shoreline-hanuman.webp'],
  ['A blessing','जामवंत का आशीर्वाद','Jamvant awakens Hanuman’s forgotten strength','/art/reader-jamvant-hanuman.webp'],
  ['The leap','सूर्य की ओर छलाँग','Child Hanuman leaping eagerly toward the glowing morning sun','/art/preview-bal-hanuman-sun.webp'],
].map(([title,hindiCaption,alt,image],i)=>({
  id:'mentor-'+i,title,hindiCaption,englishCaption:alt+'.',alt,image
}));

export function SketchShelf(){
  const [mentor,setMentor]=useState(false);
  return <>
    <div className="shelf-switch" role="group" aria-label="Choose sketches">
      <button aria-pressed={!mentor} onClick={()=>setMentor(false)}>Across the sea</button>
      <button aria-pressed={mentor} onClick={()=>setMentor(true)}>Jamvant’s counsel</button>
    </div>
    <SceneStrip key={String(mentor)} scenes={mentor ? sketches : HERO_SCENES}/>
  </>;
}
