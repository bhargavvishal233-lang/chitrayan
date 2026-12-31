import React from 'react';
import { useStore } from '../state/storeContext';
import { IconClose } from './SketchIcons';
import './Toast.css';

export const Toast: React.FC = () => {
  const { toast, dismissToast } = useStore();

  return (
    <div className="sketch-toast-region" aria-live="polite" aria-atomic="true">
      {toast && (
        <div key={toast.id} className="sketch-toast" role="status">
          <span className="sketch-toast__msg">{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              className="sketch-toast__action"
              onClick={() => {
                toast.onAction?.();
                dismissToast();
              }}
            >
              {toast.actionLabel}
            </button>
          )}
          <button
            type="button"
            className="sketch-toast__close"
            onClick={dismissToast}
            aria-label="Dismiss notification"
          >
            <IconClose size={16} />
          </button>
        </div>
      )}
    </div>
  );
};
