import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import BackToTop from '../../src/components/BackToTop';

function setScrollY(value: number) {
  Object.defineProperty(window, 'scrollY', { value, configurable: true, writable: true });
  act(() => { window.dispatchEvent(new Event('scroll')); });
}

describe('BackToTop', () => {
  beforeEach(() => {
    setScrollY(0);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is hidden when at the top of the page', () => {
    render(<BackToTop />);
    expect(screen.queryByRole('button', { name: /back to top/i })).not.toBeInTheDocument();
  });

  it('appears once the user has scrolled past the threshold', () => {
    render(<BackToTop />);
    setScrollY(500);
    expect(screen.getByRole('button', { name: /back to top/i })).toBeInTheDocument();
  });

  it('hides again when the user scrolls back near the top', () => {
    render(<BackToTop />);
    setScrollY(500);
    expect(screen.getByRole('button', { name: /back to top/i })).toBeInTheDocument();
    setScrollY(50);
    expect(screen.queryByRole('button', { name: /back to top/i })).not.toBeInTheDocument();
  });

  it('smooth-scrolls to the top when clicked', () => {
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    render(<BackToTop />);
    setScrollY(500);

    fireEvent.click(screen.getByRole('button', { name: /back to top/i }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
  });

  it('removes its scroll listener on unmount', () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    const { unmount } = render(<BackToTop />);
    unmount();
    expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function));
    remove.mockRestore();
  });
});
