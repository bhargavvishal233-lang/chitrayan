import React from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../state/storeContext';
import { Logo } from './Logo';
import { BotanicalCorner } from './SketchIcons';
import './Footer.css';

interface FooterProps {
  showHorizon?: boolean;
  horizonVariant?: 'landscape' | 'river';
}

export const Footer: React.FC<FooterProps> = ({
  showHorizon = false,
  horizonVariant = 'landscape',
}) => {
  const { siteContent } = useStore();
  const safeSocials = (
    [
      ['Instagram', siteContent.socialLinks?.instagram],
      ['YouTube', siteContent.socialLinks?.youtube],
      ['X', siteContent.socialLinks?.x],
    ] as const
  ).filter(([, href]) => typeof href === 'string' && /^https?:\/\//i.test(href.trim()));

  const horizonSrc =
    horizonVariant === 'river'
      ? '/art/horizon-river-palace.webp'
      : '/art/horizon-landscape.webp';

  return (
    <footer className="site-footer">
      {showHorizon && (
        <div className="site-footer__horizon" aria-hidden="true">
          <img
            src={horizonSrc}
            alt=""
            loading="lazy"
            className="site-footer__horizon-img"
          />
        </div>
      )}
      <div className="site-footer__rule" aria-hidden="true" />
      <div className="container-sketch site-footer__inner">
        <BotanicalCorner className="site-footer__corner site-footer__corner--left" flipY />
        <div className="site-footer__brand">
          <Logo compact animateOnce={false} />
        </div>
        <nav className="site-footer__links" aria-label="Footer links">
          <Link to="/help">Help</Link>
          <span aria-hidden="true" className="site-footer__sep" />
          <Link to="/contact">Contact</Link>
          <span aria-hidden="true" className="site-footer__sep" />
          <Link to="/privacy">Privacy</Link>
          <span aria-hidden="true" className="site-footer__sep" />
          <Link to="/terms">Terms</Link>
          <span aria-hidden="true" className="site-footer__sep" />
          <Link to="/refunds">Refunds</Link>
          {safeSocials.map(([label, href]) => (
            <React.Fragment key={label}>
              <span aria-hidden="true" className="site-footer__sep" />
              <a href={href.trim()} target="_blank" rel="noreferrer">
                {label}
              </a>
            </React.Fragment>
          ))}
        </nav>
        <BotanicalCorner className="site-footer__corner site-footer__corner--right" flipX flipY />
      </div>
    </footer>
  );
};
