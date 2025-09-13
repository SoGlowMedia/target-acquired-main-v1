/**
 * Security utilities for validating and sanitizing colors
 */

const HEX_COLOR_REGEX = /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/;
const RGB_COLOR_REGEX = /^rgb\(\s*([01]?[0-9]?[0-9]|2[0-4][0-9]|25[0-5])\s*,\s*([01]?[0-9]?[0-9]|2[0-4][0-9]|25[0-5])\s*,\s*([01]?[0-9]?[0-9]|2[0-4][0-9]|25[0-5])\s*\)$/;
const HSL_COLOR_REGEX = /^hsl\(\s*([0-3]?[0-9]?[0-9]|360)\s*,\s*([0-9]?[0-9]|100)%\s*,\s*([0-9]?[0-9]|100)%\s*\)$/;

// Allowed CSS color names (subset for security)
const SAFE_COLOR_NAMES = [
  'transparent',
  'currentColor',
  'inherit',
  'initial',
  'unset'
];

/**
 * Validates if a color string is safe to use in CSS
 * @param color - The color string to validate
 * @returns boolean indicating if the color is valid and safe
 */
export function isValidColor(color: string): boolean {
  if (!color || typeof color !== 'string') {
    return false;
  }

  const trimmedColor = color.trim().toLowerCase();

  // Check hex colors
  if (HEX_COLOR_REGEX.test(trimmedColor)) {
    return true;
  }

  // Check RGB colors
  if (RGB_COLOR_REGEX.test(trimmedColor)) {
    return true;
  }

  // Check HSL colors
  if (HSL_COLOR_REGEX.test(trimmedColor)) {
    return true;
  }

  // Check safe color names
  if (SAFE_COLOR_NAMES.includes(trimmedColor)) {
    return true;
  }

  return false;
}

/**
 * Sanitizes a color value, returning a safe default if invalid
 * @param color - The color to sanitize
 * @param defaultColor - Default color to use if invalid (defaults to #3b82f6)
 * @returns A safe color value
 */
export function sanitizeColor(color: string, defaultColor: string = '#3b82f6'): string {
  if (isValidColor(color)) {
    return color.trim();
  }
  
  // Return safe default if input is invalid
  return defaultColor;
}

/**
 * Validates hex color specifically
 * @param color - The hex color to validate
 * @returns boolean indicating if it's a valid hex color
 */
export function isValidHexColor(color: string): boolean {
  return HEX_COLOR_REGEX.test(color);
}

/**
 * Converts any valid color format to hex
 * @param color - The color to convert
 * @returns Hex color or null if conversion fails
 */
export function toHexColor(color: string): string | null {
  if (isValidHexColor(color)) {
    return color;
  }
  
  // For now, only return hex colors for security
  // Could extend to convert RGB/HSL in the future if needed
  return null;
}