import React from 'react';
import { Link } from 'react-router-dom';
import './InkButton.css';

type ButtonVariant = 'primary' | 'outline' | 'ghost' | 'disabled';
type ButtonSize = 'md' | 'sm' | 'lg';

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

type InkButtonProps =
  | (CommonProps &
      Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
        to?: undefined;
        href?: undefined;
      })
  | (CommonProps & {
      to: string;
      href?: undefined;
      onClick?: React.MouseEventHandler<HTMLAnchorElement>;
      'aria-label'?: string;
    });

export const InkButton: React.FC<InkButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  iconLeft,
  iconRight,
  className = '',
  children,
  ...rest
}) => {
  const classes = [
    'ink-btn',
    `ink-btn--${variant}`,
    `ink-btn--${size}`,
    fullWidth ? 'ink-btn--full' : '',
    loading ? 'ink-btn--loading' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      {loading ? (
        <span className="ink-btn__spinner" aria-hidden="true" />
      ) : (
        iconLeft && <span className="ink-btn__icon">{iconLeft}</span>
      )}
      <span className="ink-btn__label">{children}</span>
      {!loading && iconRight && <span className="ink-btn__icon">{iconRight}</span>}
    </>
  );

  if ('to' in rest && rest.to !== undefined) {
    const { to, onClick, ...anchorProps } = rest;
    if (variant === 'disabled') {
      return (
        <span className={classes} aria-disabled="true">
          {content}
        </span>
      );
    }
    return (
      <Link to={to} onClick={onClick} className={classes} {...anchorProps}>
        {content}
      </Link>
    );
  }

  const buttonProps = rest as React.ButtonHTMLAttributes<HTMLButtonElement>;
  const isDisabled = variant === 'disabled' || loading || buttonProps.disabled;

  return (
    <button
      type={buttonProps.type ?? 'button'}
      className={classes}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      {...buttonProps}
    >
      {content}
    </button>
  );
};
