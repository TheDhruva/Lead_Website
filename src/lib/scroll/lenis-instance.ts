import type Lenis from "lenis";

let activeLenis: Lenis | null = null;

export function setLenisInstance(instance: Lenis | null): void {
  activeLenis = instance;
}

export function getLenisInstance(): Lenis | null {
  return activeLenis;
}
