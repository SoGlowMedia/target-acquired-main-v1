import React, { useState, useRef } from 'react';
import { useAuth } from '@/contexts/AuthProvider';
import { useSubscription } from '@/contexts/SubscriptionProvider';
import { useAccessibility } from '@/contexts/AccessibilityProvider';
import { AccessibilityPreview } from '@/components/AccessibilityPreview';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { Loader2, Upload, Trash2, Settings, Shield, CreditCard, AlertTriangle, User, Accessibility, Palette, HelpCircle, Timer, BarChart3, FolderOpen, Target, PlayCircle, CheckSquare, Bot, TrendingUp, Brain, MessageSquare } from 'lucide-react';
import { FeedbackDialog } from '@/components/FeedbackDialog';
import { 
  AlertDialog, 
  AlertDialogAction, 
  AlertDialogCancel, 
  AlertDialogContent, 
  AlertDialogDescription, 
  AlertDialogFooter, 
  AlertDialogHeader, 
  AlertDialogTitle, 
  AlertDialogTrigger 
} from '@/components/ui/alert-dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useNavigate } from 'react-router-dom';
import { AdminPanel } from '@/components/AdminPanel';

import { useUserRole } from '@/hooks/useUserRole';

export default function Profile() {
  const { user, profile, updateProfile, signOut } = useAuth();
  const { subscribed, subscription_tier, subscription_end, access_type, checkSubscription, createCheckout, createPayment, openCustomerPortal } = useSubscription();
  const { settings, previewSettings, updateSettings, saveSettings, startPreview, stopPreview } = useAccessibility();
  const { isOwner, isPrivileged } = useUserRole();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user) return;

    // Validate file type and size
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }
    
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be less than 5MB');
      return;
    }

    setUploadingAvatar(true);
    try {
      const fileExt = file.name.split('.').pop();
      const timestamp = Date.now();
      const fileName = `${user.id}/avatar-${timestamp}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, file, { 
          upsert: true,
          cacheControl: '0'
        });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);

      // Add cache-busting parameter
      const avatarUrl = `${publicUrl}?t=${timestamp}`;

      await updateProfile({ avatar_url: avatarUrl });
      toast.success('Avatar updated successfully');
    } catch (error) {
      console.error('Error uploading avatar:', error);
      toast.error('Failed to update avatar');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleProfileUpdate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    
    setLoading(true);
    try {
      await updateProfile({
        full_name: formData.get('fullName') as string,
        username: formData.get('username') as string,
      });
      toast.success('Profile updated successfully');
    } catch (error) {
      console.error('Error updating profile:', error);
      toast.error('Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailUpdate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const newEmail = formData.get('email') as string;
    
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ email: newEmail });
      if (error) throw error;
      
      toast.success('Email update sent! Check your inbox to confirm.');
    } catch (error) {
      console.error('Error updating email:', error);
      toast.error('Failed to update email');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordUpdate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const newPassword = formData.get('password') as string;
    const confirmPassword = formData.get('confirmPassword') as string;
    
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    
    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      
      toast.success('Password updated successfully');
      // Reset form
      (event.target as HTMLFormElement).reset();
    } catch (error) {
      console.error('Error updating password:', error);
      toast.error('Failed to update password');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      const { error } = await supabase.functions.invoke('delete-account');
      if (error) throw error;
      
      toast.success('Account deleted successfully');
      await signOut();
      navigate('/auth');
    } catch (error) {
      console.error('Error deleting account:', error);
      toast.error('Failed to delete account');
    } finally {
      setDeletingAccount(false);
    }
  };

  const getDisplayName = () => {
    if (profile?.full_name) return profile.full_name;
    if (profile?.username) return profile.username;
    return user?.email || 'User';
  };

  const getInitials = () => {
    const name = getDisplayName();
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  if (!user) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Card>
          <CardContent className="pt-6">
            <p>Please sign in to view your profile.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <PageHeader 
        icon={Settings}
        title="Profile Settings"
        description="Manage your account and preferences"
      />

      <Tabs defaultValue="profile" className="space-y-6">
        <TabsList className="w-full overflow-x-auto scrollbar-hide md:grid md:grid-cols-6">
          <div className="flex md:contents min-w-max md:min-w-0">
            <TabsTrigger value="profile" className="flex items-center gap-2 whitespace-nowrap">
              <User className="h-4 w-4" />
              <span className="hidden sm:inline">Profile</span>
            </TabsTrigger>
            <TabsTrigger value="security" className="flex items-center gap-2 whitespace-nowrap">
              <Shield className="h-4 w-4" />
              <span className="hidden sm:inline">Security</span>
            </TabsTrigger>
            {isOwner && (
              <TabsTrigger value="subscription" className="flex items-center gap-2 whitespace-nowrap">
                <CreditCard className="h-4 w-4" />
                <span className="hidden sm:inline">Subscription</span>
              </TabsTrigger>
            )}
            <TabsTrigger value="accessibility" className="flex items-center gap-2 whitespace-nowrap">
              <Accessibility className="h-4 w-4" />
              <span className="hidden sm:inline">Accessibility</span>
            </TabsTrigger>
            <TabsTrigger value="tooltips" className="flex items-center gap-2 whitespace-nowrap">
              <HelpCircle className="h-4 w-4" />
              <span className="hidden sm:inline">Help</span>
            </TabsTrigger>
            <TabsTrigger value="deletion" className="flex items-center gap-2 whitespace-nowrap">
              <AlertTriangle className="h-4 w-4" />
              <span className="hidden sm:inline">Deletion</span>
            </TabsTrigger>
          </div>
        </TabsList>

        {/* Profile Information Tab */}
        <TabsContent value="profile" className="space-y-0">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Profile Information
              </CardTitle>
              <CardDescription>
                Update your profile picture and basic information
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Avatar Section */}
              <div className="flex items-center gap-6">
                <Avatar className="h-24 w-24">
                  <AvatarImage src={profile?.avatar_url || ''} alt="Profile picture" />
                  <AvatarFallback className="text-lg">{getInitials()}</AvatarFallback>
                </Avatar>
                <div className="space-y-2">
                  <Button
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="flex items-center gap-2"
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    {uploadingAvatar ? 'Uploading...' : 'Upload Avatar'}
                  </Button>
                  <p className="text-sm text-muted-foreground">
                    JPG, PNG or GIF. Max size 5MB.
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </div>
              </div>

              <Separator />

              {/* Profile Form */}
              <form onSubmit={handleProfileUpdate} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="fullName">Full Name</Label>
                    <Input
                      id="fullName"
                      name="fullName"
                      defaultValue={profile?.full_name || ''}
                      placeholder="Enter your full name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="username">Username</Label>
                    <Input
                      id="username"
                      name="username"
                      defaultValue={profile?.username || ''}
                      placeholder="Enter your username"
                    />
                  </div>
                </div>
                <Button type="submit" disabled={loading}>
                  {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  Update Profile
                </Button>
              </form>

              <Separator />

              {/* Feedback Section */}
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-medium">Feedback</h3>
                  <p className="text-sm text-muted-foreground">
                    Help us improve by sharing your thoughts, reporting bugs, or suggesting features
                  </p>
                </div>
                <FeedbackDialog>
                  <Button variant="outline" className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4" />
                    Send Feedback
                  </Button>
                </FeedbackDialog>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Security Settings Tab */}
        <TabsContent value="security" className="space-y-0">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Security Settings
              </CardTitle>
              <CardDescription>
                Update your email and password
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Email Update */}
              <form onSubmit={handleEmailUpdate} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email Address</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    defaultValue={user.email || ''}
                    placeholder="Enter new email address"
                  />
                  <p className="text-sm text-muted-foreground">
                    You'll need to confirm the new email address
                  </p>
                </div>
                <Button type="submit" variant="outline" disabled={loading}>
                  {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  Update Email
                </Button>
              </form>

              <Separator />

              {/* Password Update */}
              <form onSubmit={handlePasswordUpdate} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="password">New Password</Label>
                    <Input
                      id="password"
                      name="password"
                      type="password"
                      placeholder="Enter new password"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Confirm Password</Label>
                    <Input
                      id="confirmPassword"
                      name="confirmPassword"
                      type="password"
                      placeholder="Confirm new password"
                    />
                  </div>
                </div>
                <Button type="submit" variant="outline" disabled={loading}>
                  {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  Update Password
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Subscription Tab */}
        {isOwner && (
          <TabsContent value="subscription" className="space-y-6">
            {/* Current Status Card */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5" />
                  Current Subscription
                </CardTitle>
                <CardDescription>
                  Your current plan and billing information
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">Current Plan:</span>
                      <Badge variant={subscribed || access_type === 'privileged' ? "default" : "secondary"}>
                        {access_type === 'privileged' ? 'Privileged' : 
                         subscribed ? subscription_tier || 'Premium' : 'Free'}
                      </Badge>
                    </div>
                    {subscribed && subscription_end && (
                      <p className="text-sm text-muted-foreground">
                        Renews on {new Date(subscription_end).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={checkSubscription}
                      size="sm"
                    >
                      Refresh Status
                    </Button>
                    {subscribed && !isPrivileged && (
                      <Button
                        onClick={openCustomerPortal}
                        size="sm"
                      >
                        Manage Subscription
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Pricing Plans */}
            {!subscribed && (
              <Card>
                <CardHeader>
                  <CardTitle>Choose Your Plan</CardTitle>
                  <CardDescription>
                    Select the plan that best fits your needs
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Pro Plan */}
                    <div className="border rounded-lg p-6 space-y-4 hover:shadow-md transition-shadow">
                      <div className="text-center">
                        <h3 className="text-xl font-semibold">Pro</h3>
                        <div className="mt-2">
                          <span className="text-3xl font-bold">$7.99</span>
                          <span className="text-muted-foreground">/month</span>
                        </div>
                        <p className="text-sm text-muted-foreground mt-2">
                          Perfect for professionals
                        </p>
                      </div>
                      <ul className="space-y-2 text-sm">
                        <li className="flex items-center gap-2">
                          <CheckSquare className="h-4 w-4 text-green-500" />
                          Advanced analytics
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckSquare className="h-4 w-4 text-green-500" />
                          Unlimited projects
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckSquare className="h-4 w-4 text-green-500" />
                          Priority support
                        </li>
                      </ul>
                      <Button 
                        onClick={() => createCheckout('pro')}
                        className="w-full"
                        disabled={loading}
                      >
                        {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                        Choose Pro
                      </Button>
                    </div>

                    {/* Plus Plan */}
                    <div className="border rounded-lg p-6 space-y-4 hover:shadow-md transition-shadow relative">
                      <div className="absolute -top-2 left-1/2 transform -translate-x-1/2">
                        <Badge className="bg-primary text-primary-foreground">Popular</Badge>
                      </div>
                      <div className="text-center">
                        <h3 className="text-xl font-semibold">Plus</h3>
                        <div className="mt-2">
                          <span className="text-3xl font-bold">$79.99</span>
                          <span className="text-muted-foreground">/year</span>
                        </div>
                        <p className="text-sm text-muted-foreground mt-2">
                          Best value for teams
                        </p>
                        <p className="text-xs text-green-600 font-medium">
                          Save $16 per year
                        </p>
                      </div>
                      <ul className="space-y-2 text-sm">
                        <li className="flex items-center gap-2">
                          <CheckSquare className="h-4 w-4 text-green-500" />
                          Everything in Pro
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckSquare className="h-4 w-4 text-green-500" />
                          Team collaboration
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckSquare className="h-4 w-4 text-green-500" />
                          Advanced reporting
                        </li>
                      </ul>
                      <Button 
                        onClick={() => createCheckout('plus')}
                        className="w-full"
                        disabled={loading}
                      >
                        {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                        Choose Plus
                      </Button>
                    </div>

                    {/* Lifetime Plan */}
                    <div className="border rounded-lg p-6 space-y-4 hover:shadow-md transition-shadow">
                      <div className="text-center">
                        <h3 className="text-xl font-semibold">Lifetime</h3>
                        <div className="mt-2">
                          <span className="text-3xl font-bold">$129.99</span>
                          <span className="text-muted-foreground">/once</span>
                        </div>
                        <p className="text-sm text-muted-foreground mt-2">
                          Pay once, use forever
                        </p>
                      </div>
                      <ul className="space-y-2 text-sm">
                        <li className="flex items-center gap-2">
                          <CheckSquare className="h-4 w-4 text-green-500" />
                          Everything in Plus
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckSquare className="h-4 w-4 text-green-500" />
                          Lifetime access
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckSquare className="h-4 w-4 text-green-500" />
                          Future updates included
                        </li>
                      </ul>
                      <Button 
                        onClick={createPayment}
                        className="w-full"
                        variant="outline"
                        disabled={loading}
                      >
                        {loading && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                        Buy Lifetime
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        )}

        {/* Accessibility & Customization Tab */}
        <TabsContent value="accessibility" className="space-y-6">
          {/* Preview Banner */}
          <AccessibilityPreview />
          
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Accessibility className="h-5 w-5" />
                Accessibility & Customization
              </CardTitle>
              <CardDescription>
                Customize your app experience and accessibility preferences. Changes are previewed instantly.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Theme Settings */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-2">
                  <Palette className="h-4 w-4" />
                  <h3 className="font-medium">Theme Preferences</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="theme">Theme</Label>
                    <Select 
                      value={previewSettings?.theme || settings.theme} 
                      onValueChange={(value) => startPreview({ theme: value as any })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select theme" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="light">Light</SelectItem>
                        <SelectItem value="dark">Dark</SelectItem>
                        <SelectItem value="system">System</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="fontSize">Font Size</Label>
                    <Select 
                      value={previewSettings?.fontSize || settings.fontSize}
                      onValueChange={(value) => startPreview({ fontSize: value as any })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select font size" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="small">Small</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="large">Large</SelectItem>
                        <SelectItem value="extra-large">Extra Large</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Accessibility Options */}
              <div className="space-y-4">
                <h3 className="font-medium">Accessibility Options</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>High Contrast Mode</Label>
                      <p className="text-sm text-muted-foreground">
                        Increase contrast for better visibility
                      </p>
                    </div>
                    <Switch 
                      checked={previewSettings?.highContrast ?? settings.highContrast}
                      onCheckedChange={(checked) => startPreview({ highContrast: checked })}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Reduce Motion</Label>
                      <p className="text-sm text-muted-foreground">
                        Minimize animations and transitions
                      </p>
                    </div>
                    <Switch 
                      checked={previewSettings?.reduceMotion ?? settings.reduceMotion}
                      onCheckedChange={(checked) => startPreview({ reduceMotion: checked })}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Screen Reader Support</Label>
                      <p className="text-sm text-muted-foreground">
                        Enhanced compatibility with screen readers
                      </p>
                    </div>
                    <Switch 
                      checked={previewSettings?.screenReader ?? settings.screenReader}
                      onCheckedChange={(checked) => startPreview({ screenReader: checked })}
                    />
                  </div>
                </div>
              </div>

              <Separator />

              {/* App Customization */}
              <div className="space-y-4">
                <h3 className="font-medium">App Customization</h3>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Compact Layout</Label>
                      <p className="text-sm text-muted-foreground">
                        Use a more compact interface layout
                      </p>
                    </div>
                    <Switch 
                      checked={previewSettings?.compactLayout ?? settings.compactLayout}
                      onCheckedChange={(checked) => startPreview({ compactLayout: checked })}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                      <Label>Show Keyboard Shortcuts</Label>
                      <p className="text-sm text-muted-foreground">
                        Display keyboard shortcuts in tooltips
                      </p>
                    </div>
                    <Switch 
                      checked={previewSettings?.showKeyboardShortcuts ?? settings.showKeyboardShortcuts}
                      onCheckedChange={(checked) => startPreview({ showKeyboardShortcuts: checked })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="defaultView">Default Focus View</Label>
                    <Select 
                      value={previewSettings?.defaultView || settings.defaultView}
                      onValueChange={(value) => startPreview({ defaultView: value as any })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select default view" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="timer">Timer View</SelectItem>
                        <SelectItem value="tasks">Task List</SelectItem>
                        <SelectItem value="analytics">Analytics</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <div className="flex gap-3">
                {previewSettings && (
                  <Button 
                    variant="outline" 
                    onClick={stopPreview}
                    className="flex-1"
                  >
                    Cancel Preview
                  </Button>
                )}
                <Button 
                  onClick={() => {
                    if (previewSettings) {
                      updateSettings(previewSettings);
                    }
                    saveSettings();
                    toast.success('Accessibility preferences saved successfully');
                  }}
                  className="flex-1"
                  disabled={!previewSettings}
                >
                  {previewSettings ? 'Save Changes' : 'No Changes to Save'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tooltips & Help Tab */}
        <TabsContent value="tooltips" className="space-y-0">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <HelpCircle className="h-5 w-5" />
                Help & Tooltips
              </CardTitle>
              <CardDescription>
                Learn about all the features and UI elements in the app
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* AI Workflows Section */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-3">
                  <Bot className="h-4 w-4" />
                  <h3 className="font-medium">AI Workflows</h3>
                </div>
                <div className="grid gap-4">
                  <div className="flex items-start gap-3 p-3 border rounded-lg">
                    <Bot className="h-5 w-5 text-primary mt-0.5" />
                    <div>
                      <h4 className="font-medium">AI Project Creation</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Use the "Plan with AI" button to create complete project structures. Upload files, requirements, or notes, and AI will generate detailed project plans with milestones and tasks.
                      </p>
                      <div className="mt-2">
                        <Button variant="outline" size="sm" onClick={() => navigate('/projects')}>
                          Go to Projects
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 border rounded-lg">
                    <TrendingUp className="h-5 w-5 text-primary mt-0.5" />
                    <div>
                      <h4 className="font-medium">Adaptive Estimates (with approval)</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        AI analyzes your actual vs. estimated time to suggest improved task estimates. All suggestions are rounded to 15-minute increments and require your explicit approval before being applied.
                      </p>
                      <div className="mt-2">
                        <Button variant="outline" size="sm" onClick={() => navigate('/projects')}>
                          View Estimate Suggestions
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 border rounded-lg">
                    <BarChart3 className="h-5 w-5 text-primary mt-0.5" />
                    <div>
                      <h4 className="font-medium">AI Strategy Insights</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Get strategic analysis using variance trends (estimated vs. actual time) to identify bottlenecks, suggest workload balancing, and provide pacing recommendations. Best insights come from adding estimates and logging sessions.
                      </p>
                      <div className="mt-2">
                        <Button variant="outline" size="sm" onClick={() => navigate('/analytics')}>
                          Open AI Strategy
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <Separator />

              {/* FAQ Section */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-3">
                  <Brain className="h-4 w-4" />
                  <h3 className="font-medium">Frequently Asked Questions</h3>
                </div>
                <div className="space-y-4">
                  <div className="p-4 bg-muted/30 border rounded-lg">
                    <h4 className="font-medium mb-2">Task status vs performance state vs priority levels</h4>
                    <div className="space-y-2 text-sm text-muted-foreground">
                      <p><strong>Task status:</strong> Your workflow state (todo/doing/done) that you directly control through editing and checklist actions.</p>
                      <p><strong>Performance state:</strong> Calculated metrics (ahead, on-track, at-risk, overrun, done) based on actual vs. estimated time, due dates, and pace.</p>
                      <p><strong>Priority levels:</strong> Urgency indicators (high/medium/low) shown in AI recommendations to help you prioritize suggestions.</p>
                    </div>
                  </div>

                  <div className="p-4 bg-muted/30 border rounded-lg">
                    <h4 className="font-medium mb-2">Do I need estimates for AI features?</h4>
                    <p className="text-sm text-muted-foreground">
                      Estimates aren't required to use the app, but they unlock performance insights and AI analysis. The more you use estimates and log sessions, the better AI can identify variance trends and provide strategic recommendations.
                    </p>
                  </div>

                  <div className="p-4 bg-muted/30 border rounded-lg">
                    <h4 className="font-medium mb-2">What about large or private attachments?</h4>
                    <p className="text-sm text-muted-foreground">
                      Files are securely handled and summarized for AI analysis. Very large files (15MB+) may be used as metadata only. All attachments are stored privately and accessed securely during AI processing.
                    </p>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Focus & Timer Section */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-3">
                  <Timer className="h-4 w-4" />
                  <h3 className="font-medium">Focus & Timer Features</h3>
                </div>
                <div className="grid gap-4">
                  <div className="flex items-start gap-3 p-3 border rounded-lg">
                    <PlayCircle className="h-5 w-5 text-primary mt-0.5" />
                    <div>
                      <h4 className="font-medium">Pomodoro Timer</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Start focused work sessions with the Pomodoro technique. Default sessions are 25 minutes with 5-minute breaks.
                      </p>
                      <div className="mt-2">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button variant="outline" size="sm">Try it</Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Navigate to Focus page to start a timer session</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-start gap-3 p-3 border rounded-lg">
                    <Target className="h-5 w-5 text-primary mt-0.5" />
                    <div>
                      <h4 className="font-medium">Task Selection</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Choose which task to focus on during your timer session. This helps track time spent on specific activities.
                      </p>
                      <div className="mt-2">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button variant="outline" size="sm">Learn More</Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Click the task selector before starting a timer</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 border rounded-lg">
                    <CheckSquare className="h-5 w-5 text-primary mt-0.5" />
                    <div>
                      <h4 className="font-medium">Break Management</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Automatic break timers help you maintain productivity while preventing burnout. Short breaks after work sessions, longer breaks after multiple cycles.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Projects & Tasks Section */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-3">
                  <FolderOpen className="h-4 w-4" />
                  <h3 className="font-medium">Projects & Task Management</h3>
                </div>
                <div className="grid gap-4">
                  <div className="flex items-start gap-3 p-3 border rounded-lg">
                    <FolderOpen className="h-5 w-5 text-primary mt-0.5" />
                    <div>
                      <h4 className="font-medium">Project Organization</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Create projects to organize your work. Each project can contain multiple milestones and tasks for better structure.
                      </p>
                      <div className="mt-2">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button variant="outline" size="sm">Create Project</Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>Use the "+" button in the Projects page</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 border rounded-lg">
                    <Target className="h-5 w-5 text-primary mt-0.5" />
                    <div>
                      <h4 className="font-medium">Milestones</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Break down projects into milestones to track major progress points. Set deadlines and mark completion status.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 border rounded-lg">
                    <CheckSquare className="h-5 w-5 text-primary mt-0.5" />
                    <div>
                      <h4 className="font-medium">Task Checklist</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Add detailed tasks under each milestone. Check them off as you complete them to track your progress.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Analytics Section */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-3">
                  <BarChart3 className="h-4 w-4" />
                  <h3 className="font-medium">Analytics & Insights</h3>
                </div>
                <div className="grid gap-4">
                  <div className="flex items-start gap-3 p-3 border rounded-lg">
                    <BarChart3 className="h-5 w-5 text-primary mt-0.5" />
                    <div>
                      <h4 className="font-medium">Time Tracking Charts</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        View detailed charts of your focus sessions, break patterns, and productivity trends over time.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 border rounded-lg">
                    <Timer className="h-5 w-5 text-primary mt-0.5" />
                    <div>
                      <h4 className="font-medium">Performance Metrics</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Track your focus efficiency, session completion rates, and daily/weekly productivity patterns.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 p-3 border rounded-lg">
                    <Target className="h-5 w-5 text-primary mt-0.5" />
                    <div>
                      <h4 className="font-medium">Goal Progress</h4>
                      <p className="text-sm text-muted-foreground mt-1">
                        Monitor progress towards your daily and weekly focus goals. Set targets and track achievement rates.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Keyboard Shortcuts */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-3">
                  <Settings className="h-4 w-4" />
                  <h3 className="font-medium">Keyboard Shortcuts</h3>
                </div>
                <div className="grid gap-3">
                  <div className="flex justify-between items-center p-2 bg-muted/50 rounded">
                    <span className="text-sm">Start/Stop Timer</span>
                    <Badge variant="outline" className="font-mono">Space</Badge>
                  </div>
                  <div className="flex justify-between items-center p-2 bg-muted/50 rounded">
                    <span className="text-sm">Skip Break</span>
                    <Badge variant="outline" className="font-mono">Esc</Badge>
                  </div>
                  <div className="flex justify-between items-center p-2 bg-muted/50 rounded">
                    <span className="text-sm">Open Task Selector</span>
                    <Badge variant="outline" className="font-mono">Ctrl + T</Badge>
                  </div>
                  <div className="flex justify-between items-center p-2 bg-muted/50 rounded">
                    <span className="text-sm">Navigate to Focus</span>
                    <Badge variant="outline" className="font-mono">Ctrl + 1</Badge>
                  </div>
                  <div className="flex justify-between items-center p-2 bg-muted/50 rounded">
                    <span className="text-sm">Navigate to Projects</span>
                    <Badge variant="outline" className="font-mono">Ctrl + 2</Badge>
                  </div>
                  <div className="flex justify-between items-center p-2 bg-muted/50 rounded">
                    <span className="text-sm">Navigate to Analytics</span>
                    <Badge variant="outline" className="font-mono">Ctrl + 3</Badge>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Tips & Best Practices */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-3">
                  <HelpCircle className="h-4 w-4" />
                  <h3 className="font-medium">Tips & Best Practices</h3>
                </div>
                <div className="space-y-3">
                  <div className="p-3 bg-primary/5 border border-primary/20 rounded-lg">
                    <h4 className="font-medium text-primary mb-1">🎯 Stay Focused</h4>
                    <p className="text-sm text-muted-foreground">
                      Choose one specific task before starting each timer session. This helps maintain focus and improves productivity tracking.
                    </p>
                  </div>
                  <div className="p-3 bg-accent/5 border border-accent/20 rounded-lg">
                    <h4 className="font-medium text-accent-foreground mb-1">⏰ Take Breaks</h4>
                    <p className="text-sm text-muted-foreground">
                      Don't skip breaks! They're essential for maintaining long-term productivity and preventing mental fatigue.
                    </p>
                  </div>
                  <div className="p-3 bg-success/5 border border-success/20 rounded-lg">
                    <h4 className="font-medium text-success-foreground mb-1">📊 Review Analytics</h4>
                    <p className="text-sm text-muted-foreground">
                      Check your analytics regularly to identify patterns and optimize your productivity workflow.
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Account Deletion Tab */}
        <TabsContent value="deletion" className="space-y-6">
          {/* Admin Panel - only visible to admins */}
          <AdminPanel />
          
          <Card className="border-destructive/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="h-5 w-5" />
                Danger Zone
              </CardTitle>
              <CardDescription>
                Irreversible actions that will affect your account
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                <div className="p-4 border border-destructive/20 rounded-lg bg-destructive/5">
                  <h3 className="font-medium text-destructive mb-2">Account Deletion</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Once you delete your account, there is no going back. This action will:
                  </p>
                  <ul className="list-disc list-inside text-sm text-muted-foreground space-y-1 mb-4">
                    <li>Permanently delete all your projects, milestones, and tasks</li>
                    <li>Remove all focus session history and analytics data</li>
                    <li>Delete your profile information and avatar</li>
                    <li>Cancel any active subscriptions</li>
                    <li>Remove all associated billing history</li>
                  </ul>
                  <p className="text-sm text-destructive font-medium">
                    This action cannot be undone.
                  </p>
                </div>
                
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" className="flex items-center gap-2">
                      <Trash2 className="h-4 w-4" />
                      Delete Account
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This action cannot be undone. This will permanently delete your
                        account and remove all your data from our servers, including:
                        <ul className="list-disc list-inside mt-2 space-y-1">
                          <li>All projects, milestones, and tasks</li>
                          <li>Focus session history and analytics</li>
                          <li>Profile information and avatar</li>
                          <li>Subscription and billing history</li>
                        </ul>
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={handleDeleteAccount}
                        disabled={deletingAccount}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        {deletingAccount && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                        Delete Account
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}