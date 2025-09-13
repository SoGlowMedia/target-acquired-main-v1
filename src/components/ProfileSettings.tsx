import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthProvider';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { toast } from '@/hooks/use-toast';
import { Eye, Users, Globe } from 'lucide-react';

type ProfileVisibility = 'private' | 'workspace' | 'public';

interface Profile {
  full_name: string | null;
  avatar_url: string | null;
  profile_visibility: ProfileVisibility;
}

export const ProfileSettings: React.FC = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      fetchProfile();
    }
  }, [user]);

  const fetchProfile = async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('full_name, avatar_url, profile_visibility')
        .eq('user_id', user?.id)
        .single();

      if (error) throw error;
      setProfile({
        ...data,
        profile_visibility: data.profile_visibility as ProfileVisibility
      });
    } catch (error) {
      console.error('Error fetching profile:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateVisibility = async (visibility: ProfileVisibility) => {
    if (!user) return;

    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ profile_visibility: visibility })
        .eq('user_id', user.id);

      if (error) throw error;

      setProfile(prev => prev ? { ...prev, profile_visibility: visibility } : null);
      
      toast({
        title: "Privacy Settings Updated",
        description: `Your profile visibility is now set to ${visibility}.`,
      });
    } catch (error) {
      console.error('Error updating profile visibility:', error);
      toast({
        title: "Update Failed",
        description: "Failed to update privacy settings. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div>Loading profile settings...</div>;
  if (!profile) return <div>No profile found</div>;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Eye className="h-5 w-5" />
          Profile Privacy Settings
        </CardTitle>
        <CardDescription>
          Control who can see your profile information
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>Profile Visibility</Label>
          <Select
            value={profile.profile_visibility}
            onValueChange={updateVisibility}
            disabled={saving}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="private">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4" />
                  <div>
                    <div className="font-medium">Private</div>
                    <div className="text-sm text-muted-foreground">Only you can see your profile</div>
                  </div>
                </div>
              </SelectItem>
              <SelectItem value="workspace">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  <div>
                    <div className="font-medium">Workspace Members</div>
                    <div className="text-sm text-muted-foreground">Visible to your workspace co-members</div>
                  </div>
                </div>
              </SelectItem>
              <SelectItem value="public">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4" />
                  <div>
                    <div className="font-medium">Public</div>
                    <div className="text-sm text-muted-foreground">Visible to all authenticated users</div>
                  </div>
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="text-sm text-muted-foreground">
          <strong>Current setting:</strong> Your profile is{' '}
          {profile.profile_visibility === 'private' && 'only visible to yourself'}
          {profile.profile_visibility === 'workspace' && 'visible to your workspace co-members'}
          {profile.profile_visibility === 'public' && 'visible to all authenticated users'}
        </div>
      </CardContent>
    </Card>
  );
};