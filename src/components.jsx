import { Component, useEffect, useState } from 'react';

// Runs the callback when the browser says the connection is back.
export function useOnline(callback) {
  useEffect(() => {
    window.addEventListener('online', callback);
    return () => window.removeEventListener('online', callback);
  }, [callback]);
}

export function Loading({ className }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className={className} role="status">
      <p>Loading…</p>
      {slow && <p className="slow">Still working. A slow connection or a sleeping server can take up to a minute.</p>}
    </div>
  );
}

export function LoadError({ className, message, onRetry }) {
  return (
    <div className={className} role="alert">
      <p>{message}</p>
      <button className="retry" type="button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}

const IMAGE_RETRY_MS = [2000, 5000];

function ImageWithRetry({ src, alt, ...props }) {
  const [tries, setTries] = useState(0);
  const [status, setStatus] = useState('loading'); // loading | ready | waiting | failed

  const retry = () => {
    setStatus('loading');
    setTries((n) => n + 1);
  };

  useEffect(() => {
    if (status !== 'waiting' && status !== 'failed') return undefined;
    const timer = status === 'waiting' ? setTimeout(retry, IMAGE_RETRY_MS[tries]) : undefined;
    window.addEventListener('online', retry);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', retry);
    };
  }, [status, tries]);

  // The button may sit inside a project link, so keep the tap from opening it.
  const press = (e) => {
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    retry();
  };

  // A new address on retries stops the browser reusing the failed request.
  const url = tries && !src.startsWith('blob:') ? `${src}?retry=${tries}` : src;

  return (
    <span className={`img-box ${status}`}>
      {status !== 'waiting' && status !== 'failed' && (
        <img
          {...props}
          src={url}
          alt={alt}
          onLoad={() => setStatus('ready')}
          onError={() => setStatus(tries < IMAGE_RETRY_MS.length ? 'waiting' : 'failed')}
        />
      )}
      {status === 'failed' && (
        <span
          className="img-retry"
          role="button"
          tabIndex={0}
          aria-label={`Retry loading image${alt ? `: ${alt}` : ''}`}
          title="Image did not load. Tap to retry."
          onClick={press}
          onKeyDown={press}
        >
          ↻ <span>Retry image</span>
        </span>
      )}
    </span>
  );
}

// A different picture starts again from zero.
export const Img = (props) => <ImageWithRetry key={props.src} {...props} />;

// Without this, one rendering error leaves a blank page.
export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <LoadError
        className="pub pub-status"
        message="Something broke while showing this page."
        onRetry={() => window.location.reload()}
      />
    );
  }
}
