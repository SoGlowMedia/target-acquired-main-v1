import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Search, UserPlus, Link, Copy, Check } from 'lucide-react';
import { useWorkspaceMembers } from '@/hooks/useWorkspaces';
import { useAuth } from '@/contexts/AuthProvider';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

const formatSafeDate = (v: unknown) => {
  const s = typeof v === 'string' ? v.replace(' ', 'T') : '';
  const d = new Date(s);
  return isNaN(d.getTime()) ? 'Unknown' : d.toLocaleDateString();
};

const safeRole = (v: unknown) => {
  const r = String(v || 'viewer').toLowerCase();
  return ['owner','admin','editor','viewer'].includes(r) ? r as any : 'viewer';
};

export default function WorkspaceMembersPage() {
  const { workspaceId } = useParams<{workspaceId: string}>();
  const navigate = useNavigate();
  const { session } = useAuth();

  // Guard: no flashing errors on first paint
  const { data: membersRaw = [], error, loading } = useWorkspaceMembers(workspaceId || '');

  const members = Array.isArray(membersRaw) ? membersRaw : [];

  React.useEffect(() => {
    if (!session) navigate('/auth');
  }, [session, navigate]);

  return (
    <div className="max-w-3xl mx-auto p-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Workspace Members</CardTitle>
          <Button variant="outline" onClick={() => navigate(-1)}>Back</Button>
        </CardHeader>
        <CardContent className="space-y-6">
          {loading && <div className="text-sm text-muted-foreground">Loading members…</div>}
          {error && <div className="text-sm text-red-600">Failed to load members.</div>}

          {!loading && !error && (
            <>
              {/* Invite */}
              <InviteMemberForm workspaceId={workspaceId!} />
              
              {/* Invite Link */}
              <InviteLinkSection workspaceId={workspaceId!} />

              {/* Members list */}
              <div className="space-y-2">
                <div className="text-sm font-medium">Current Members</div>
                <div className="space-y-2 border rounded-md p-2 max-h-72 overflow-y-auto">
                  {members.length === 0 ? (
                    <div className="text-sm text-muted-foreground text-center py-6">No members found</div>
                  ) : (
                    members.map((m, idx) => {
                      const name = (m.profiles?.full_name || 'Unknown User').trim();
                      const initial = (name[0] || 'U').toUpperCase();
                      const role = safeRole(m.role);
                      return (
                        <div key={m.user_id || `m-${idx}`} className="flex items-center justify-between p-2 rounded-md border">
                          <div className="flex items-center gap-2">
                            <Avatar className="h-8 w-8"><AvatarFallback>{initial}</AvatarFallback></Avatar>
                            <div>
                              <div className="text-sm font-medium">{name}</div>
                              <div className="text-xs text-muted-foreground">Joined {formatSafeDate(m.joined_at)}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <RolePicker workspaceId={workspaceId!} userId={m.user_id} role={role} />
                            <Badge>{role.charAt(0).toUpperCase() + role.slice(1)}</Badge>
                            <RemoveButton workspaceId={workspaceId!} userId={m.user_id} />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function InviteMemberForm({ workspaceId }: {workspaceId: string}) {
  const [searchTerm, setSearchTerm] = React.useState('');
  const [role, setRole] = React.useState<'viewer'|'editor'|'admin'>('viewer');
  const [submitting, setSubmitting] = React.useState(false);
  const [searching, setSearching] = React.useState(false);
  const [searchResults, setSearchResults] = React.useState<any[]>([]);
  const { toast } = useToast();

  const searchUsers = async () => {
    if (searchTerm.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    try {
      setSearching(true);
      // Search for users by username (basic profile info only)
      const { data, error } = await supabase
        .from('profiles')
        .select('user_id, username, full_name')
        .or(`username.ilike.%${searchTerm}%,full_name.ilike.%${searchTerm}%`)
        .limit(10);

      if (error) throw error;
      setSearchResults(data || []);
    } catch (e: any) {
      console.error(e);
      toast({
        title: 'Search failed',
        description: e.message || 'Failed to search users',
        variant: 'destructive',
      });
    } finally {
      setSearching(false);
    }
  };

  const onInvite = async (userId: string, username: string) => {
    try {
      setSubmitting(true);
      const { error } = await supabase.functions.invoke('workspace-invite', {
        body: { workspaceId, userId, role }
      });
      if (error) throw error;
      
      setSearchTerm('');
      setSearchResults([]);
      toast({
        title: 'Member invited',
        description: `${username} has been added to the workspace`,
      });
      // Refresh the page to update the member list
      window.location.reload();
    } catch (e: any) {
      console.error(e);
      toast({
        title: 'Failed to invite',
        description: e.message || 'Unknown error occurred',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  React.useEffect(() => {
    const debounceTimer = setTimeout(() => {
      if (searchTerm.trim()) {
        searchUsers();
      } else {
        setSearchResults([]);
      }
    }, 300);

    return () => clearTimeout(debounceTimer);
  }, [searchTerm]);

  return (
    <div className="space-y-4">
      <div className="text-sm font-medium">Invite New Member</div>
      
      {/* Search Input */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search users by username or name..." 
            value={searchTerm} 
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={role} onValueChange={(v) => setRole(v as any)}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Role" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="viewer">Viewer</SelectItem>
            <SelectItem value="editor">Editor</SelectItem>
            <SelectItem value="admin">Admin</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Search Results */}
      {searching && (
        <div className="text-sm text-muted-foreground">Searching users...</div>
      )}

      {searchResults.length > 0 && (
        <div className="space-y-2">
          <div className="text-sm font-medium">Search Results</div>
          <div className="space-y-2 border rounded-md p-2 max-h-60 overflow-y-auto">
            {searchResults.map((user) => {
              const displayName = user.full_name?.trim() || user.username || 'Unknown User';
              const initial = (displayName[0] || 'U').toUpperCase();
              
              return (
                <div key={user.user_id} className="flex items-center justify-between p-2 rounded-md border">
                  <div className="flex items-center gap-2">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback>{initial}</AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="text-sm font-medium">{displayName}</div>
                      {user.username && (
                        <div className="text-xs text-muted-foreground">@{user.username}</div>
                      )}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => onInvite(user.user_id, user.username || displayName)}
                    disabled={submitting}
                    className="flex items-center gap-1"
                  >
                    <UserPlus className="h-3 w-3" />
                    {submitting ? 'Adding...' : 'Add'}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {searchTerm.trim().length >= 2 && !searching && searchResults.length === 0 && (
        <div className="text-sm text-muted-foreground text-center py-4">
          No users found matching "{searchTerm}"
        </div>
      )}

      {searchTerm.trim().length > 0 && searchTerm.trim().length < 2 && (
        <div className="text-xs text-muted-foreground">
          Type at least 2 characters to search for users
        </div>
      )}
    </div>
  );
}

function RolePicker({ workspaceId, userId, role }: {workspaceId: string, userId: string, role: 'owner'|'admin'|'editor'|'viewer'}) {
  const [value, setValue] = React.useState(role);
  const { toast } = useToast();

  const onSave = async (next: typeof value) => {
    setValue(next);
    try {
      const { error } = await supabase.functions.invoke('workspace-member-update', { 
        body: { workspaceId, userId, role: next } 
      });
      if (error) throw error;
      toast({
        title: 'Role updated',
        description: `Member role changed to ${next}`,
      });
    } catch (e: any) {
      console.error(e);
      setValue(role); // Revert on error
      toast({
        title: 'Failed to update role',
        description: e.message || 'Unknown error occurred',
        variant: 'destructive',
      });
    }
  };

  return (
    <Select value={value} onValueChange={onSave}>
      <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="viewer">Viewer</SelectItem>
        <SelectItem value="editor">Editor</SelectItem>
        <SelectItem value="admin">Admin</SelectItem>
      </SelectContent>
    </Select>
  );
}

function InviteLinkSection({ workspaceId }: { workspaceId: string }) {
  const [inviteLink, setInviteLink] = React.useState<string>('');
  const [role, setRole] = React.useState<'viewer'|'editor'|'admin'>('viewer');
  const [generating, setGenerating] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const { toast } = useToast();

  const generateInviteLink = async () => {
    try {
      setGenerating(true);
      const { data, error } = await supabase.functions.invoke('workspace-invite-link', {
        body: { workspaceId, role }
      });
      
      if (error) throw error;
      
      const link = `${window.location.origin}/auth?invite=${data.token}`;
      setInviteLink(link);
      toast({
        title: 'Invite link generated',
        description: 'Share this link to invite new users',
      });
    } catch (e: any) {
      console.error(e);
      toast({
        title: 'Failed to generate invite link',
        description: e.message || 'Unknown error occurred',
        variant: 'destructive',
      });
    } finally {
      setGenerating(false);
    }
  };

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      toast({
        title: 'Copied!',
        description: 'Invite link copied to clipboard',
      });
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      toast({
        title: 'Failed to copy',
        description: 'Please copy the link manually',
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="space-y-4 border-t pt-4">
      <div className="text-sm font-medium">Invite New Users</div>
      <div className="text-xs text-muted-foreground">
        Generate a signup link for people who don't have an account yet
      </div>
      
      <div className="flex items-center gap-2">
        <Select value={role} onValueChange={(v) => setRole(v as any)}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Default Role" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="viewer">Viewer</SelectItem>
            <SelectItem value="editor">Editor</SelectItem>
            <SelectItem value="admin">Admin</SelectItem>
          </SelectContent>
        </Select>
        
        <Button 
          onClick={generateInviteLink} 
          disabled={generating}
          className="flex items-center gap-2"
        >
          <Link className="h-4 w-4" />
          {generating ? 'Generating...' : 'Generate Link'}
        </Button>
      </div>

      {inviteLink && (
        <div className="space-y-2">
          <div className="text-xs font-medium text-muted-foreground">Invite Link</div>
          <div className="flex items-center gap-2">
            <Input 
              value={inviteLink} 
              readOnly 
              className="font-mono text-sm"
            />
            <Button 
              size="sm" 
              variant="outline" 
              onClick={copyToClipboard}
              className="flex items-center gap-1"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <div className="text-xs text-muted-foreground">
            Share this link with people you want to invite. They'll be prompted to create an account and join your workspace.
          </div>
        </div>
      )}
    </div>
  );
}

function RemoveButton({ workspaceId, userId }: {workspaceId: string, userId: string}) {
  const [busy, setBusy] = React.useState(false);
  const { toast } = useToast();

  const onRemove = async () => {
    setBusy(true);
    try {
      const { error } = await supabase.functions.invoke('workspace-member-remove', { 
        body: { workspaceId, userId } 
      });
      if (error) throw error;
      toast({
        title: 'Member removed',
        description: 'Member has been removed from the workspace',
      });
      // Refresh the page to update the member list
      window.location.reload();
    } catch (e: any) {
      console.error(e);
      toast({
        title: 'Failed to remove member',
        description: e.message || 'Unknown error occurred',
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button variant="outline" size="sm" onClick={onRemove} disabled={busy}>
      {busy ? 'Removing...' : 'Remove'}
    </Button>
  );
}