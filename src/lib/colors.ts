export function darkenHex(hex: string, amount = 0.25): string {
  if (!hex || !hex.startsWith('#')) return '#6b7280';
  
  const clamp = (value: number) => Math.max(0, Math.min(255, value));
  
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  
  const darkerR = Math.round(r * (1 - amount));
  const darkerG = Math.round(g * (1 - amount));
  const darkerB = Math.round(b * (1 - amount));
  
  return `#${clamp(darkerR).toString(16).padStart(2, '0')}${clamp(darkerG).toString(16).padStart(2, '0')}${clamp(darkerB).toString(16).padStart(2, '0')}`;
}

export function lightenHex(hex: string, amount = 0.15): string {
  if (!hex || !hex.startsWith('#')) return '#6b7280';
  
  const clamp = (value: number) => Math.max(0, Math.min(255, value));
  
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  
  const lighterR = Math.round(r + (255 - r) * amount);
  const lighterG = Math.round(g + (255 - g) * amount);
  const lighterB = Math.round(b + (255 - b) * amount);
  
  return `#${clamp(lighterR).toString(16).padStart(2, '0')}${clamp(lighterG).toString(16).padStart(2, '0')}${clamp(lighterB).toString(16).padStart(2, '0')}`;
}

export function isValidHex(hex: string): boolean {
  return /^#[0-9A-F]{6}$/i.test(hex);
}