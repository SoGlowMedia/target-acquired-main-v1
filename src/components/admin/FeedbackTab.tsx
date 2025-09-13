
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { toast } from '@/hooks/use-toast';
import { MessageSquare, Clock, CheckCircle, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';

type FeedbackStatus = 'open' | 'in_review' | 'resolved';

interface Feedback {
  id: string;
  user_id: string;
  message: string;
  category: string | null;
  page_url: string | null;
  status: FeedbackStatus;
  admin_response: string | null;
  responded_by: string | null;
  responded_at: string | null;
  created_at: string;
  updated_at: string;
  profiles?: {
    full_name: string | null;
    avatar_url: string | null;
    username: string | null;
  } | null;
}

export function FeedbackTab() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'all' | FeedbackStatus>('all');
  const [selectedFeedback, setSelectedFeedback] = useState<Feedback | null>(null);
  const [adminResponse, setAdminResponse] = useState('');
  const [newStatus, setNewStatus] = useState<FeedbackStatus | ''>('');

  const { data: feedback = [], isLoading } = useQuery({
    queryKey: ['admin-feedback', statusFilter],
    queryFn: async () => {
      let query = supabase
        .from('feedback')
        .select(`
          *,
          profiles:user_id (
            full_name,
            avatar_url,
            username
          )
        `)
        .order('created_at', { ascending: false });

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }

      const { data, error } = await query;
      if (error) throw error;
      
      // Transform the data to ensure proper typing
      const transformedData: Feedback[] = (data || []).map(item => ({
        ...item,
        profiles: Array.isArray(item.profiles) ? item.profiles[0] : item.profiles
      }));
      
      return transformedData;
    },
  });

  const updateFeedbackMutation = useMutation({
    mutationFn: async ({ id, status, response }: { id: string; status: FeedbackStatus; response?: string }) => {
      const updateData: any = { 
        status,
        updated_at: new Date().toISOString()
      };
      
      if (response !== undefined) {
        updateData.admin_response = response;
        updateData.responded_at = new Date().toISOString();
      }

      const { error } = await supabase
        .from('feedback')
        .update(updateData)
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-feedback'] });
      toast({
        title: "Success",
        description: "Feedback updated successfully",
      });
      setSelectedFeedback(null);
      setAdminResponse('');
      setNewStatus('');
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const getStatusIcon = (status: FeedbackStatus) => {
    switch (status) {
      case 'open': return <AlertCircle className="h-4 w-4" />;
      case 'in_review': return <Clock className="h-4 w-4" />;
      case 'resolved': return <CheckCircle className="h-4 w-4" />;
      default: return <MessageSquare className="h-4 w-4" />;
    }
  };

  const getStatusColor = (status: FeedbackStatus) => {
    switch (status) {
      case 'open': return 'destructive';
      case 'in_review': return 'default';
      case 'resolved': return 'secondary';
      default: return 'outline';
    }
  };

  const handleUpdateFeedback = () => {
    if (!selectedFeedback || !newStatus) return;

    updateFeedbackMutation.mutate({
      id: selectedFeedback.id,
      status: newStatus as FeedbackStatus,
      response: adminResponse.trim() || undefined,
    });
  };

  const getUserDisplayName = (feedback: Feedback) => {
    if (feedback.profiles?.full_name) return feedback.profiles.full_name;
    if (feedback.profiles?.username) return feedback.profiles.username;
    return 'Anonymous User';
  };

  const handleFeedbackClick = (item: Feedback) => {
    setSelectedFeedback(item);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Feedback Management</h2>
          <p className="text-muted-foreground">Review and respond to user feedback</p>
        </div>
        
        <Select value={statusFilter} onValueChange={(value: 'all' | FeedbackStatus) => setStatusFilter(value)}>
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Feedback</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="in_review">In Review</SelectItem>
            <SelectItem value="resolved">Resolved</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {feedback.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <MessageSquare className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground">
              {statusFilter === 'all' ? 'No feedback submitted yet' : `No ${statusFilter} feedback`}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {feedback.map((item) => (
            <Card key={item.id} className="cursor-pointer hover:bg-muted/50" onClick={() => handleFeedbackClick(item)}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant={getStatusColor(item.status)} className="gap-1">
                      {getStatusIcon(item.status)}
                      {item.status.replace('_', ' ')}
                    </Badge>
                    {item.category && (
                      <Badge variant="outline">{item.category}</Badge>
                    )}
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {format(new Date(item.created_at), 'MMM d, yyyy')}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <span>From: {getUserDisplayName(item)}</span>
                  {item.page_url && (
                    <span>• Page: {new URL(item.page_url).pathname}</span>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm line-clamp-3">{item.message}</p>
                {item.admin_response && (
                  <div className="mt-3 p-3 bg-muted rounded-md">
                    <p className="text-sm font-medium text-muted-foreground mb-1">Admin Response:</p>
                    <p className="text-sm">{item.admin_response}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {selectedFeedback && (
        <Card className="border-primary">
          <CardHeader>
            <CardTitle>Update Feedback</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Original Message</Label>
              <div className="mt-1 p-3 bg-muted rounded-md">
                <p className="text-sm">{selectedFeedback.message}</p>
              </div>
            </div>

            <div>
              <Label htmlFor="status">Status</Label>
              <Select value={newStatus} onValueChange={(value: FeedbackStatus) => setNewStatus(value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="open">Open</SelectItem>
                  <SelectItem value="in_review">In Review</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="response">Admin Response (optional)</Label>
              <Textarea
                id="response"
                placeholder="Add a response to the user..."
                value={adminResponse}
                onChange={(e) => setAdminResponse(e.target.value)}
                className="min-h-[100px]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setSelectedFeedback(null);
                  setAdminResponse('');
                  setNewStatus('');
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleUpdateFeedback}
                disabled={!newStatus || updateFeedbackMutation.isPending}
              >
                {updateFeedbackMutation.isPending ? 'Updating...' : 'Update Feedback'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
