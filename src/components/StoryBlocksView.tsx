import React from 'react';
import type { StoryBlock } from '../data/samplePages';
import './StoryBlocksView.css';

interface StoryBlocksViewProps {
  blocks?: StoryBlock[];
  hindiText: string;
  className?: string;
}

function resolveSpeakerTone(speaker: string): string {
  const normalized = speaker.trim();
  if (/^(हनुमान|श्रीराम|अंगद)/.test(normalized)) return 'saffron';
  if (/^((माता )?सीता|जामवंत|त्रिजटा|सुरसा)/.test(normalized)) return 'ochre';
  if (/^(रावण|लंकिनी|इन्द्रजित)/.test(normalized)) return 'crimson';
  if (/^विभीषण/.test(normalized)) return 'sage';
  return 'ochre';
}

function formatDialogueText(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('“') || trimmed.startsWith('"')) {
    return trimmed;
  }
  return `“${trimmed}”`;
}

/**
 * Renders either ordered story blocks (narration + speaker dialogues) OR fallback plain hindiText,
 * strictly avoiding duplicate rendering when both fields exist in the edition manifest.
 */
export const StoryBlocksView: React.FC<StoryBlocksViewProps> = ({
  blocks,
  hindiText,
  className = '',
}) => {
  const normalizedBlocks: StoryBlock[] =
    blocks && blocks.length > 0
      ? blocks
      : hindiText
          .split(/\n\n+/)
          .map((para) => para.trim())
          .filter(Boolean)
          .map((para) => ({ text: para }));

  return (
    <div className={`story-blocks hindi-reading ${className}`.trim()} lang="hi">
      {normalizedBlocks.map((block, idx) =>
        block.speaker ? (
          <blockquote
            key={idx}
            className="story-blocks__dialogue"
            data-speaker-tone={resolveSpeakerTone(block.speaker)}
          >
            <cite className="story-blocks__speaker hindi-display">{block.speaker}</cite>
            <span className="story-blocks__quote">{formatDialogueText(block.text)}</span>
          </blockquote>
        ) : (
          <p key={idx} className="story-blocks__para">
            {block.text}
          </p>
        ),
      )}
    </div>
  );
};
