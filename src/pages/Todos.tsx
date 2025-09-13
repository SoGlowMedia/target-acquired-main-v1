import { useState } from 'react';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { Plus, CheckSquare, LogIn } from 'lucide-react';
import { useTodoLists } from '@/hooks/useTodoLists';
import { TodoListCard } from '@/components/TodoListCard';
import { TodoListCreateDialog } from '@/components/TodoListCreateDialog';
import { EmptyState } from '@/components/ui/empty-state';
import { useAuth } from '@/contexts/AuthProvider';

export default function Todos() {
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const { data: todoLists, loading, error } = useTodoLists();
  const { signedIn, loading: authLoading } = useAuth();

  if (loading || authLoading) {
    return (
      <div className="container mx-auto p-6">
        <PageHeader
          title="Todos"
          description="Manage your todo lists and tasks"
          icon={CheckSquare}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-64 bg-muted/50 rounded-lg animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto p-6">
        <PageHeader
          title="Todos"
          description="Manage your todo lists and tasks"
          icon={CheckSquare}
        />
        <div className="text-center text-destructive mt-8">
          Failed to load todo lists. Please try again.
        </div>
      </div>
    );
  }

  // Show sign-in prompt if user is not authenticated
  if (!signedIn) {
    return (
      <div className="container mx-auto p-6">
        <PageHeader
          title="Todos"
          description="Manage your todo lists and tasks"
          icon={CheckSquare}
        />
        <EmptyState
          title="Sign in to manage your todo lists"
          description="You need to be signed in to create and manage your todo lists"
          action={
            <Button onClick={() => window.location.href = '/auth'}>
              <LogIn className="w-4 h-4 mr-2" />
              Sign In
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6">
      <div className="flex justify-between items-start">
        <PageHeader
          title="Todos"
          description="Manage your todo lists and tasks"
          icon={CheckSquare}
        />
        <Button onClick={() => setShowCreateDialog(true)}>
          <Plus className="w-4 h-4 mr-2" />
          New List
        </Button>
      </div>

      {todoLists && todoLists.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-6">
          {todoLists.map((list) => (
            <TodoListCard key={list.id} todoList={list} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No todo lists yet"
          description="Create your first todo list to start organizing your tasks"
          action={
            <Button onClick={() => setShowCreateDialog(true)}>
              <Plus className="w-4 h-4 mr-2" />
              Create Todo List
            </Button>
          }
        />
      )}

      <TodoListCreateDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
      />
    </div>
  );
}