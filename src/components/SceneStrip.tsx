import React, { useCallback, useEffect, useState } from 'react';
import type { SceneItem } from '../data/books';
import { Tape, TornEdge } from './PaperSurface';
import { Dialog } from './Dialog';
import { InkButton } from './InkButton';
import { BrassHinge, IconArrowLeft, IconArrowRight } from './SketchIcons';
import './SceneStrip.css';

interface SceneStripProps {
  scenes: SceneItem[];
}

export const SceneStrip: React.FC<SceneStripProps> = ({ scenes }) => {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const activeScene = activeIndex !== null ? scenes[activeIndex] : null;

  const goPrev = useCallback(() => {
    setActiveIndex((idx) => (idx === null ? null : (idx - 1 + scenes.length) % scenes.length));
  }, [scenes.length]);

  const goNext = useCallback(() => {
    setActiveIndex((idx) => (idx === null ? null : (idx + 1) % scenes.length));
  }, [scenes.length]);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, goPrev, goNext]);

  return (
    <section className="scene-strip" aria-label="Story preview scenes">
      <TornEdge />
      <div className="container-sketch scene-strip__inner">
        <div className="scene-strip__row">
          {scenes.map((scene, index) => (
            <React.Fragment key={scene.id}>
              <button
                type="button"
                className="scene-strip__thumb"
                onClick={() => setActiveIndex(index)}
                aria-label={`Open scene ${index + 1}: ${scene.title}`}
              >
                <Tape angle={index % 2 === 0 ? 'flat' : 'right'} className="scene-strip__tape" />
                <span className="scene-strip__frame">
                  <img
                    src={scene.image}
                    alt={scene.alt}
                    loading="lazy"
                    width={764}
                    height={508}
                    className="scene-strip__img"
                  />
                </span>
                <span className="plate-title">
                  <i>0{index + 1}</i> {scene.title}
                </span>
              </button>
              {index < scenes.length - 1 && (
                <span className="scene-strip__hinge" aria-hidden="true">
                  <BrassHinge />
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      <Dialog
        open={activeScene !== null}
        onClose={() => setActiveIndex(null)}
        title={activeScene ? `Scene ${activeIndex! + 1} of ${scenes.length} · ${activeScene.title}` : ''}
        maxWidth="740px"
      >
        {activeScene && (
          <div className="scene-viewer">
            <div className="scene-viewer__media">
              <img
                key={activeScene.id}
                src={activeScene.image}
                alt={activeScene.alt}
                className="scene-viewer__img"
              />
            </div>
            <p lang="hi" className="scene-viewer__hindi hindi-reading">
              {activeScene.hindiCaption}
            </p>
            <p className="scene-viewer__english">{activeScene.englishCaption}</p>
            <div className="scene-viewer__controls">
              <InkButton
                type="button"
                variant="outline"
                size="sm"
                onClick={goPrev}
                iconLeft={<IconArrowLeft size={18} />}
              >
                Previous
              </InkButton>
              <span className="scene-viewer__counter" aria-live="polite">
                {activeIndex! + 1} / {scenes.length}
              </span>
              <InkButton
                type="button"
                variant="primary"
                size="sm"
                onClick={goNext}
                iconRight={<IconArrowRight size={18} />}
              >
                Next
              </InkButton>
            </div>
          </div>
        )}
      </Dialog>
    </section>
  );
};
