export const GRAMS = { kg: 1000, g: 1, lb: 453.59237, oz: 28.349523125 }

export type WeightUnit = keyof typeof GRAMS
