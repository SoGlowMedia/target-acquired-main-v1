import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Trash2, UserPlus, Crown, Shield, User } from 'lucide-react';
import { useAdminUsers, useAddAdmin, useRemoveAdmin } from '@/hooks/useAdminOperations';
import { useUserRole } from '@/hooks/useUserRole';

const roleIcons = {
  owner: Crown,
  admin: Shield,
  privileged_member: User,
};

const roleColors = {
  owner: 'destructive',
  admin: 'default',
  privileged_member: 'secondary',
} as const;

export function AdminsTab() {
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<'admin' | 'privileged_member'>('admin');
  
  const { isOwner } = useUserRole();
  const { data: adminUsers, isLoading } = useAdminUsers();
  const addAdmin = useAddAdmin();
  const removeAdmin = useRemoveAdmin();

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserEmail.trim()) return;

    await addAdmin.mutateAsync({
      email: newUserEmail.trim(),
      role: newUserRole
    });
    
    setNewUserEmail('');
    setNewUserRole('admin');
  };

  const handleRemoveAdmin = (userId: string) => {
    removeAdmin.mutate(userId);
  };

  if (!isOwner) {
    return (
      <Card className="border-destructive bg-destructive/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <Shield className="h-5 w-5" />
            Owner Access Required
          </CardTitle>
          <CardDescription>
            Only workspace owners can manage administrators and privileged members.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Add Administrator</CardTitle>
          <CardDescription>
            Grant admin or privileged member roles to users. Admins can manage privileged members, owners can manage all roles.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddAdmin} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="admin-email">User Email</Label>
                <Input
                  id="admin-email"
                  type="email"
                  placeholder="user@example.com"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  disabled={addAdmin.isPending}
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="role">Role</Label>
                <Select value={newUserRole} onValueChange={(value: 'admin' | 'privileged_member') => setNewUserRole(value)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select role" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="privileged_member">Privileged Member</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div className="flex items-end">
                <Button 
                  type="submit" 
                  disabled={addAdmin.isPending || !newUserEmail.trim()}
                  className="w-full"
                >
                  <UserPlus className="h-4 w-4 mr-2" />
                  Add
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Administrators ({adminUsers?.length || 0})</CardTitle>
          <CardDescription>
            Manage owners, admins, and privileged members
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary"></div>
            </div>
          ) : adminUsers && adminUsers.length > 0 ? (
            <div className="space-y-4">
              {adminUsers.map((user) => {
                const RoleIcon = roleIcons[user.role];
                return (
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
                           Granted: {new Date(user.granted_at).toLocaleDateString()}
                         </div>
                       </div>
                     </div>
                    <div className="flex items-center gap-2">
                      <Badge 
                        variant={roleColors[user.role]}
                        className="flex items-center gap-1"
                      >
                        <RoleIcon className="h-3 w-3" />
                        {user.role.replace('_', ' ')}
                      </Badge>
                      {user.role !== 'owner' && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => handleRemoveAdmin(user.user_id)}
                          disabled={removeAdmin.isPending}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              No administrators found
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}