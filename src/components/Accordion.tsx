import React, { useId, useState } from 'react';
import './Accordion.css';

export interface AccordionItem {
  id: string;
  title: string;
  content: React.ReactNode;
}

interface AccordionProps {
  items: AccordionItem[];
  defaultOpenId?: string | null;
  className?: string;
}

export const Accordion: React.FC<AccordionProps> = ({
  items,
  defaultOpenId = null,
  className = '',
}) => {
  const [openId, setOpenId] = useState<string | null>(defaultOpenId);
  const baseId = useId();

  return (
    <div className={`sketch-accordion ${className}`}>
      {items.map((item) => {
        const isOpen = openId === item.id;
        const triggerId = `${baseId}-trigger-${item.id}`;
        const panelId = `${baseId}-panel-${item.id}`;

        return (
          <div
            key={item.id}
            className={`sketch-accordion__item ${isOpen ? 'is-open' : ''}`}
          >
            <button
              type="button"
              id={triggerId}
              aria-expanded={isOpen}
              aria-controls={panelId}
              className="sketch-accordion__trigger"
              onClick={() => setOpenId(isOpen ? null : item.id)}
            >
              <span className="sketch-accordion__title">{item.title}</span>
              <span className="sketch-accordion__symbol" aria-hidden="true">
                {isOpen ? '−' : '+'}
              </span>
            </button>
            <div
              id={panelId}
              role="region"
              aria-labelledby={triggerId}
              hidden={!isOpen}
              className="sketch-accordion__panel"
            >
              {item.content}
            </div>
          </div>
        );
      })}
    </div>
  );
};
