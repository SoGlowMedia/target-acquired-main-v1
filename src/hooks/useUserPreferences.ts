import { useState, useEffect } from 'react';

export interface UserPreferences {
  weeklyFocusGoal: number; // in minutes
  dismissedNotifications: string[];
  theme: 'light' | 'dark' | 'system';
}

const defaultPreferences: UserPreferences = {
  weeklyFocusGoal: 1200, // 20 hours per week (default)
  dismissedNotifications: [],
  theme: 'system'
};

const PREFERENCES_KEY = 'user-preferences-v1';

export function useUserPreferences() {
  const [preferences, setPreferences] = useState<UserPreferences>(defaultPreferences);
  const [loading, setLoading] = useState(true);

  // Load preferences from localStorage on mount
  useEffect(() => {
    try {
      const savedPreferences = localStorage.getItem(PREFERENCES_KEY);
      if (savedPreferences) {
        const parsed = JSON.parse(savedPreferences);
        setPreferences({ ...defaultPreferences, ...parsed });
      }
    } catch (error) {
      console.error('Failed to parse user preferences:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  // Save preferences to localStorage
  const savePreferences = (newPreferences: Partial<UserPreferences>) => {
    const updated = { ...preferences, ...newPreferences };
    setPreferences(updated);
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(updated));
  };

  // Update weekly focus goal
  const setWeeklyFocusGoal = (minutes: number) => {
    savePreferences({ weeklyFocusGoal: Math.max(0, minutes) });
  };

  // Dismiss notification
  const dismissNotification = (notificationId: string) => {
    if (!preferences.dismissedNotifications.includes(notificationId)) {
      savePreferences({ 
        dismissedNotifications: [...preferences.dismissedNotifications, notificationId] 
      });
    }
  };

  // Check if notification is dismissed
  const isNotificationDismissed = (notificationId: string) => {
    return preferences.dismissedNotifications.includes(notificationId);
  };

  // Reset preferences
  const resetPreferences = () => {
    setPreferences(defaultPreferences);
    localStorage.removeItem(PREFERENCES_KEY);
  };

  return {
    preferences,
    loading,
    savePreferences,
    setWeeklyFocusGoal,
    dismissNotification,
    isNotificationDismissed,
    resetPreferences
  };
}