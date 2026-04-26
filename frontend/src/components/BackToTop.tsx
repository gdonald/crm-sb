import { useEffect, useState } from 'react';
import backToTopUrl from '../assets/back-to-top.svg';

const THRESHOLD = 200;

export default function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > THRESHOLD);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      aria-label="Back to top"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      style={{
        position: 'fixed',
        bottom: '1.25rem',
        right: '1.25rem',
        padding: 0,
        border: 'none',
        background: 'transparent',
        cursor: 'pointer',
        zIndex: 1050,
        boxShadow: 'none',
      }}
    >
      <img
        src={backToTopUrl}
        alt=""
        width={48}
        height={48}
        style={{ filter: 'drop-shadow(0 3px 2px rgba(0, 0, 0, 0.35))' }}
      />
    </button>
  );
}
