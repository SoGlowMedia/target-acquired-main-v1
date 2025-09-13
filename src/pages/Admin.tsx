
import React from 'react';
import { useUserRole } from '@/hooks/useUserRole';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Shield } from 'lucide-react';
import { PrivilegedAccessTab } from '@/components/admin/PrivilegedAccessTab';
import { AdminsTab } from '@/components/admin/AdminsTab';
import { FeedbackTab } from '@/components/admin/FeedbackTab';

export default function Admin() {
  const { isPrivileged, isOwner, isLoading } = useUserRole();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!isPrivileged) {
    return (
      <div className="container mx-auto py-8">
        <Card className="border-destructive bg-destructive/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <Shield className="h-5 w-5" />
              Access Denied
            </CardTitle>
            <CardDescription>
              You don't have permission to access this page. Only administrators and owners can view the admin panel.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 space-y-6">
      <div className="flex items-center gap-2">
        <Shield className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Admin Panel</h1>
      </div>

      <Tabs defaultValue="privileged" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="privileged">Privileged Access</TabsTrigger>
          <TabsTrigger value="admins" disabled={!isOwner}>
            Admins {!isOwner && "(Owner Only)"}
          </TabsTrigger>
          <TabsTrigger value="feedback">Feedback</TabsTrigger>
        </TabsList>

        <TabsContent value="privileged">
          <PrivilegedAccessTab />
        </TabsContent>

        <TabsContent value="admins">
          <AdminsTab />
        </TabsContent>

        <TabsContent value="feedback">
          <FeedbackTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
