import {useState} from 'react';
import {HERO_SCENES, type SceneItem} from '../data/books';
import {SceneStrip} from './SceneStrip';

const sketches: SceneItem[] = [
  ['A question','जामवंत का प्रश्न','Jamvant at sunset, one paw outstretched'],
  ['The ring','राम की मुद्रिका','Hanuman looks at the ring in his palm'],
  ['A blessing','जामवंत का आशीर्वाद','Jamvant blesses Hanuman by the shore'],
  ['The resolve','उड़ान का संकल्प','Hanuman rises above the sea as his scarf catches the wind'],
].map(([title,hindiCaption,alt],i)=>({
  id:'mentor-'+i,title,hindiCaption,englishCaption:alt+'.',alt,image:'/art/jamvant-'+i+'.webp'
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
