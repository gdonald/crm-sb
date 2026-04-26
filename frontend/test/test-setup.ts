import '@testing-library/jest-dom';
import { server } from './msw/server';

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

// jsdom returns "" for transition/animation duration, which dom-helpers
// (used by react-bootstrap transitions) parses to NaN and passes to setTimeout.
// Default empty values to "0s" so timers get a real number.
const transitionTimingProp = /^(transition|animation)(Duration|Delay)$/;
const transitionTimingCss = /^(transition|animation)-(duration|delay)$/;
const originalGetComputedStyle = window.getComputedStyle.bind(window);
window.getComputedStyle = ((...args: Parameters<typeof originalGetComputedStyle>) => {
  const style = originalGetComputedStyle(...args);
  return new Proxy(style, {
    get(target, prop, receiver) {
      if (prop === 'getPropertyValue') {
        return (name: string) => target.getPropertyValue(name) || (transitionTimingCss.test(name) ? '0s' : '');
      }
      const value = Reflect.get(target, prop, receiver);
      if (typeof prop === 'string' && transitionTimingProp.test(prop) && !value) {
        return '0s';
      }
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}) as typeof window.getComputedStyle;

class MemoryStorage {
  private store = new Map<string, string>();
  get length(): number { return this.store.size; }
  clear(): void { this.store.clear(); }
  getItem(key: string): string | null { return this.store.get(key) ?? null; }
  key(i: number): string | null { return Array.from(this.store.keys())[i] ?? null; }
  removeItem(key: string): void { this.store.delete(key); }
  setItem(key: string, value: string): void { this.store.set(key, String(value)); }
}

Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), writable: true });
Object.defineProperty(globalThis, 'sessionStorage', { value: new MemoryStorage(), writable: true });

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  private callback: IntersectionObserverCallback;
  private targets = new Set<Element>();
  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    MockIntersectionObserver.instances.push(this);
  }
  observe(target: Element): void { this.targets.add(target); }
  unobserve(target: Element): void { this.targets.delete(target); }
  disconnect(): void { this.targets.clear(); }
  takeRecords(): IntersectionObserverEntry[] { return []; }
  trigger(isIntersecting: boolean): void {
    const entries: IntersectionObserverEntry[] = Array.from(this.targets).map((target) => ({
      target,
      isIntersecting,
      intersectionRatio: isIntersecting ? 1 : 0,
      boundingClientRect: target.getBoundingClientRect(),
      intersectionRect: target.getBoundingClientRect(),
      rootBounds: null,
      time: Date.now(),
    }));
    this.callback(entries, this as unknown as IntersectionObserver);
  }
}

Object.defineProperty(globalThis, 'IntersectionObserver', {
  value: MockIntersectionObserver,
  writable: true,
  configurable: true,
});

export function triggerLastIntersection(isIntersecting = true): void {
  const last = MockIntersectionObserver.instances.at(-1);
  if (last) last.trigger(isIntersecting);
}

export function resetIntersectionObservers(): void {
  MockIntersectionObserver.instances = [];
}
