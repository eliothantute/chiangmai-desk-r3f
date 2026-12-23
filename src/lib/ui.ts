// halo doux couleur du fond derrière textes / icônes flottants : lisibles sur la scène, sans pastille
// (un seul `filter` explicite : plusieurs classes drop-shadow-[…] de Tailwind 4 s'écrasent entre elles)
export const HALO_DAY =
  "[filter:drop-shadow(0_0_1.5px_rgb(234_230_223))_drop-shadow(0_0_4px_rgb(234_230_223))_drop-shadow(0_0_10px_rgb(234_230_223/0.9))]";
export const HALO_NIGHT =
  "[filter:drop-shadow(0_0_1.5px_rgb(11_13_20))_drop-shadow(0_0_4px_rgb(11_13_20))_drop-shadow(0_0_10px_rgb(11_13_20/0.9))]";
