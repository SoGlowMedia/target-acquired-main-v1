import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

export interface AccessibilitySettings {
  theme: 'light' | 'dark' | 'system';
  fontSize: 'small' | 'medium' | 'large' | 'extra-large';
  highContrast: boolean;
  reduceMotion: boolean;
  screenReader: boolean;
  compactLayout: boolean;
  showKeyboardShortcuts: boolean;
  defaultView: 'timer' | 'tasks' | 'analytics';
}

interface AccessibilityContextType {
  settings: AccessibilitySettings;
  previewSettings: AccessibilitySettings | null;
  updateSettings: (newSettings: Partial<AccessibilitySettings>) => void;
  saveSettings: () => void;
  startPreview: (previewSettings: Partial<AccessibilitySettings>) => void;
  stopPreview: () => void;
  applySettings: (settingsToApply: AccessibilitySettings) => void;
}

const defaultSettings: AccessibilitySettings = {
  theme: 'system',
  fontSize: 'medium',
  highContrast: false,
  reduceMotion: false,
  screenReader: false,
  compactLayout: false,
  showKeyboardShortcuts: true,
  defaultView: 'timer',
};

const AccessibilityContext = createContext<AccessibilityContextType | undefined>(undefined);

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AccessibilitySettings>(defaultSettings);
  const [previewSettings, setPreviewSettings] = useState<AccessibilitySettings | null>(null);

  // Load settings from localStorage on mount
  useEffect(() => {
    const savedSettings = localStorage.getItem('accessibility-settings');
    if (savedSettings) {
      try {
        const parsed = JSON.parse(savedSettings);
        setSettings({ ...defaultSettings, ...parsed });
      } catch (error) {  
        console.error('Failed to parse accessibility settings:', error);
      }
    }
  }, []);

  // Apply settings to document when they change
  useEffect(() => {
    const activeSettings = previewSettings || settings;
    applySettings(activeSettings);
  }, [settings, previewSettings]);

  const applySettings = (settingsToApply: AccessibilitySettings) => {
    const root = document.documentElement;
    
    // Apply theme
    if (settingsToApply.theme !== 'system') {
      root.classList.remove('light', 'dark');
      root.classList.add(settingsToApply.theme);
    } else {
      root.classList.remove('light', 'dark');
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.classList.add(prefersDark ? 'dark' : 'light');
    }
    
    // Apply font size
    root.classList.remove('text-small', 'text-medium', 'text-large', 'text-extra-large');
    root.classList.add(`text-${settingsToApply.fontSize}`);
    
    // Apply high contrast
    if (settingsToApply.highContrast) {
      root.classList.add('high-contrast');
    } else {
      root.classList.remove('high-contrast');
    }
    
    // Apply reduced motion
    if (settingsToApply.reduceMotion) {
      root.classList.add('reduce-motion');
    } else {
      root.classList.remove('reduce-motion');
    }
    
    // Apply screen reader support
    if (settingsToApply.screenReader) {
      root.classList.add('screen-reader-mode');
    } else {
      root.classList.remove('screen-reader-mode');
    }
    
    // Apply compact layout
    if (settingsToApply.compactLayout) {
      root.classList.add('compact-layout');
    } else {
      root.classList.remove('compact-layout');
    }
    
    // Store keyboard shortcuts preference
    root.setAttribute('data-show-shortcuts', settingsToApply.showKeyboardShortcuts.toString());
  };

  const updateSettings = (newSettings: Partial<AccessibilitySettings>) => {
    setSettings(current => ({ ...current, ...newSettings }));
  };

  const saveSettings = () => {
    localStorage.setItem('accessibility-settings', JSON.stringify(settings));
    setPreviewSettings(null);
  };

  const startPreview = (preview: Partial<AccessibilitySettings>) => {
    setPreviewSettings({ ...settings, ...preview });
  };

  const stopPreview = () => {
    setPreviewSettings(null);
  };

  return (
    <AccessibilityContext.Provider 
      value={{
        settings,
        previewSettings,
        updateSettings,
        saveSettings,
        startPreview,
        stopPreview,
        applySettings,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  if (context === undefined) {
    throw new Error('useAccessibility must be used within an AccessibilityProvider');
  }
  return context;
}