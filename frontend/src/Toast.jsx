import { useCallback, useEffect, useRef, useState } from 'react';
import { ToastContext } from './toastContext';

export function ToastProvider({ children }) {
  const [notice, setNotice] = useState(null);
  const timer = useRef(null);
  const closeCallback = useRef(null);

  const dismiss = useCallback(() => {
    window.clearTimeout(timer.current);
    const callback = closeCallback.current;
    closeCallback.current = null;
    setNotice(null);
    if (callback) callback();
  }, []);

  const showSuccess = useCallback((message, onSuccessClose, action) => {
    window.clearTimeout(timer.current);
    closeCallback.current = onSuccessClose || null;
    setNotice({ type: 'success', message, action });
    timer.current = window.setTimeout(() => {
      const callback = closeCallback.current;
      closeCallback.current = null;
      setNotice(null);
      if (callback) callback();
    }, 1800);
  }, []);

  const showError = useCallback((message) => {
    window.clearTimeout(timer.current);
    closeCallback.current = null;
    setNotice({ type: 'error', message });
    timer.current = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  useEffect(() => {
    if (!notice || notice.type !== 'success') return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notice, dismiss]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={{ showSuccess, showError }}>
      {children}
      {notice && notice.type === 'success' && (
        <div className="toast-backdrop" onClick={dismiss}>
          <div
            className="success-popup"
            role="status"
            aria-live="polite"
            onClick={(event) => event.stopPropagation()}
          >
            <svg className="success-check" viewBox="0 0 52 52" aria-hidden="true">
              <circle className="success-check-circle" cx="26" cy="26" r="24" fill="none" />
              <path className="success-check-mark" fill="none" d="M14 27l8 8 16-18" />
            </svg>
            <p>{notice.message}</p>
            {notice.action && (
              <button type="button" className="ghost"
                onClick={() => {
                  notice.action.onClick();
                  dismiss();
                }}>
                {notice.action.label}
              </button>
            )}
            <button type="button" className="toast-close" aria-label="Close" onClick={dismiss}>×</button>
          </div>
        </div>
      )}
      {notice && notice.type === 'error' && (
        <div className="error-toast" role="status" aria-live="polite" onClick={dismiss}>
          {notice.message}
        </div>
      )}
    </ToastContext.Provider>
  );
}
