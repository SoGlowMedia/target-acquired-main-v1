import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Trash2, UserPlus, Mail } from 'lucide-react';
import { usePrivilegedUsers, useAddAdmin, useRevokeAccess, useInviteUser } from '@/hooks/useAdminOperations';
import { AdminPanel } from '@/components/AdminPanel';

export function PrivilegedAccessTab() {
  const [newUserEmail, setNewUserEmail] = useState('');
  const [showInviteButton, setShowInviteButton] = useState(false);
  
  const { data: privilegedUsers, isLoading } = usePrivilegedUsers();
  const addAdmin = useAddAdmin();
  const revokeAccess = useRevokeAccess();
  const inviteUser = useInviteUser();

  const handleGrantAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserEmail.trim()) return;

    try {
      console.log('[CLIENT] Invoking admin-add-admin with:', { 
        email: newUserEmail.trim(),
        role: 'privileged_member' 
      });
      
      await addAdmin.mutateAsync({
        email: newUserEmail.trim(),
        role: 'privileged_member'
      });
      
      setNewUserEmail('');
      setShowInviteButton(false);
    } catch (error: any) {
      console.error('[CLIENT] Error in grant access:', {
        error,
        name: error?.name,
        message: error?.message,
        cause: error?.cause
      });
      
      // Show invite button if user not found
      if (error.message?.includes('No user found') || error.message?.includes('USER_NOT_FOUND')) {
        setShowInviteButton(true);
      }
    }
  };

  const handleSendInvite = async () => {
    if (!newUserEmail.trim()) return;
    
    try {
      await inviteUser.mutateAsync(newUserEmail.trim());
      setNewUserEmail('');
      setShowInviteButton(false);
    } catch (error) {
      // Error already handled by the mutation
    }
  };

  const handleRevokeAccess = (userId: string) => {
    revokeAccess.mutate(userId);
  };

  return (
    <div className="space-y-6">
      {/* Existing Admin Panel for backward compatibility */}
      <AdminPanel />
      
      <Card>
        <CardHeader>
          <CardTitle>Grant Privileged Access</CardTitle>
          <CardDescription>
            Grant free access to users without payment restrictions. They will have standard project use rights but no management privileges.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleGrantAccess} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">User Email</Label>
              <div className="space-y-2">
                <div className="flex gap-2">
                  <Input
                    id="email"
                    type="email"
                    placeholder="user@example.com"
                    value={newUserEmail}
                    onChange={(e) => {
                      setNewUserEmail(e.target.value);
                      setShowInviteButton(false);
                    }}
                    disabled={addAdmin.isPending || inviteUser.isPending}
                  />
                  <Button 
                    type="submit" 
                    disabled={addAdmin.isPending || inviteUser.isPending || !newUserEmail.trim()}
                    size="sm"
                  >
                    <UserPlus className="h-4 w-4 mr-2" />
                    Grant Access
                  </Button>
                </div>
                
                {showInviteButton && (
                  <div className="flex gap-2 items-center">
                    <div className="text-sm text-muted-foreground flex-1">
                      User not found. Send them an invitation to sign up first.
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSendInvite}
                      disabled={inviteUser.isPending || !newUserEmail.trim()}
                    >
                      <Mail className="h-4 w-4 mr-2" />
                      Send Invite
                    </Button>
                  </div>
                )}
                
                <div className="text-sm text-muted-foreground">
                  The user must have an account with this email. If they haven't signed up yet, use "Send Invite".
                </div>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Privileged Users ({privilegedUsers?.length || 0})</CardTitle>
          <CardDescription>
            Users with free access outside the payment system
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
            </div>
          ) : privilegedUsers && privilegedUsers.length > 0 ? (
            <div className="space-y-4">
              {privilegedUsers.map((user) => (
                <div key={user.user_id} className="flex items-center justify-between p-4 border rounded-lg">
                   <div className="flex items-center gap-3">
                     <Avatar className="h-10 w-10">
                       <AvatarImage src={undefined} />
                       <AvatarFallback>
                         {user.email_masked?.split(' ').map(n => n[0]).join('') || 
                          user.email_masked?.slice(0, 2).toUpperCase() || '??'}
                       </AvatarFallback>
                     </Avatar>
                     <div>
                       <div className="font-medium">
                         {user.email_masked || 'Unnamed User'}
                       </div>
                       <div className="text-sm text-muted-foreground">
                         Access: {user.access_type}
                       </div>
                     </div>
                   </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">Privileged</Badge>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => handleRevokeAccess(user.user_id)}
                      disabled={revokeAccess.isPending}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              No privileged users found
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
