import React from "react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Shield } from "lucide-react";

export default function CalendarConnectButton() {
  return (
    <div className="space-y-4">
      <Alert>
        <Shield className="h-4 w-4" />
        <AlertDescription>
          Google Calendar integration is temporarily disabled for security review.
        </AlertDescription>
      </Alert>
      <Button disabled variant="outline">
        Connect Google Calendar (Disabled)
      </Button>
    </div>
  );
}