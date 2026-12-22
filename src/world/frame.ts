import { fit } from '../render/camera';

/** How many times farther up and down the street an upright screen sees than a wide one. Measured on resize only: the simulation asks for it a lot. */
export const FRAME = { tall: 1 };

if (typeof window !== 'undefined') {
  const measure = (): void => { FRAME.tall = fit(window.innerWidth / window.innerHeight); };
  measure(); window.addEventListener('resize', measure);
}
