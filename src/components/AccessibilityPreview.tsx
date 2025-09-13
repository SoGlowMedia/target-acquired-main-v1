import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Eye, EyeOff } from 'lucide-react';
import { useAccessibility } from '@/contexts/AccessibilityProvider';

export function AccessibilityPreview() {
  const { previewSettings, stopPreview } = useAccessibility();

  if (!previewSettings) return null;

  return (
    <Card className="border-primary/50 bg-primary/5">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-primary" />
            <CardTitle className="text-sm">Preview Mode Active</CardTitle>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={stopPreview}
            className="h-8 w-8 p-0"
          >
            <EyeOff className="h-4 w-4" />
          </Button>
        </div>
        <CardDescription className="text-xs">
          You're previewing accessibility changes. They'll be applied after saving.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="flex flex-wrap gap-1">
          {previewSettings.highContrast && (
            <Badge variant="secondary" className="text-xs">High Contrast</Badge>
          )}
          {previewSettings.reduceMotion && (
            <Badge variant="secondary" className="text-xs">Reduced Motion</Badge>
          )}
          {previewSettings.screenReader && (
            <Badge variant="secondary" className="text-xs">Screen Reader</Badge>
          )}
          {previewSettings.compactLayout && (
            <Badge variant="secondary" className="text-xs">Compact Layout</Badge>
          )}
          <Badge variant="outline" className="text-xs">
            {previewSettings.fontSize} text
          </Badge>
          <Badge variant="outline" className="text-xs">
            {previewSettings.theme} theme
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}