import { fit } from '../render/camera';

export const FRAME = {
  /** How many times farther up and down the street an upright screen sees than a wide one. Measured on resize only: the simulation asks for it a lot. */
  tall: 1,
  /** How far this picture falls between the last two steps, 0 to 1. For drawing only: whatever moves fast is drawn there, or it shakes. */
  mix: 1,
};

if (typeof window !== 'undefined') {
  const measure = (): void => { FRAME.tall = fit(window.innerWidth / window.innerHeight); };
  measure(); window.addEventListener('resize', measure);
}
