import React from 'react';
import { Link } from 'react-router-dom';
import type { CollectionId } from '../data/books';
import { Tape } from './PaperSurface';
import './CollectionTile.css';

interface CollectionTileProps {
  collection: CollectionId;
  image: string;
  alt: string;
}

export const CollectionTile: React.FC<CollectionTileProps> = ({
  collection,
  image,
  alt,
}) => {
  return (
    <Link
      to={`/explore?collection=${encodeURIComponent(collection)}`}
      className="collection-tile"
      aria-label={`Browse ${collection} collection`}
    >
      <Tape angle="flat" className="collection-tile__tape" />
      <div className="collection-tile__frame">
        <img
          src={image}
          alt={alt}
          loading="lazy"
          className="collection-tile__img"
        />
        <span className="collection-tile__ribbon">
          <span className="collection-tile__swirl" aria-hidden="true">~</span>
          <span>{collection}</span>
          <span className="collection-tile__swirl" aria-hidden="true">~</span>
        </span>
      </div>
    </Link>
  );
};
