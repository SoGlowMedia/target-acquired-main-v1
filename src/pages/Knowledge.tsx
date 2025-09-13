import { useState, useEffect } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Plus, Search, BookOpen, Target, Filter, X, FolderOpen } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useStrategies } from '@/hooks/useStrategies';
import { useProjectNotes } from '@/hooks/useProjectNotes';
import { useProjectTree } from '@/hooks/useProjectTree';
import { StrategyCard } from '@/components/StrategyCard';
import { ProjectNoteCard } from '@/components/ProjectNoteCard';
import { CreateNoteDialog } from '@/components/CreateNoteDialog';
import { ProjectNotesTree } from '@/components/knowledge/ProjectNotesTree';
import { StudyTab } from '@/components/StudyTab';

export default function Knowledge() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState('strategies');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [showCreateNote, setShowCreateNote] = useState(false);
  const [noteContext, setNoteContext] = useState<{ projectId?: string; milestoneId?: string; checklistItemId?: string }>({});

  // Handle URL parameters for direct navigation to specific notes
  useEffect(() => {
    const tab = searchParams.get('tab');
    const taskId = searchParams.get('task');
    const milestoneId = searchParams.get('milestone');
    const viewNoteId = searchParams.get('viewNote');
    
    if (tab === 'notes') {
      setActiveTab('notes');
    }
    
    // If there's a task or milestone ID in the URL, we could potentially scroll to it
    // For now, just switch to the notes tab
    if (taskId || milestoneId || viewNoteId) {
      setActiveTab('notes');
    }
  }, [searchParams]);

  // Get the note ID to auto-view from URL
  const autoViewNoteId = searchParams.get('viewNote');

  const { strategies, loading: strategiesLoading } = useStrategies();
  const { notes, loading: notesLoading } = useProjectNotes();
  const { data: projects = [] } = useProjectTree();

  // Get all unique tags from both strategies and notes
  const allTags = Array.from(new Set([
    ...strategies.flatMap(s => s.tags),
    ...notes.flatMap(n => n.tags)
  ])).sort();

  // Filter strategies
  const filteredStrategies = strategies.filter(strategy => {
    const matchesSearch = !searchQuery || 
      strategy.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      strategy.summary?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesTag = selectedTag === 'all' || strategy.tags.includes(selectedTag);
    
    const matchesProject = selectedProjectId === 'all' || 
      (strategy.project_filters?.projectIds && 
       strategy.project_filters.projectIds.includes(selectedProjectId));
    
    return matchesSearch && matchesTag && matchesProject;
  });

  // Filter notes
  const filteredNotes = notes.filter(note => {
    const matchesSearch = !searchQuery || 
      note.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      note.content?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      note.project_title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      note.milestone_title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      note.checklist_item_title?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const matchesTag = selectedTag === 'all' || note.tags.includes(selectedTag);
    const matchesProject = selectedProjectId === 'all' || note.project_id === selectedProjectId;
    
    return matchesSearch && matchesTag && matchesProject;
  });

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedTag('all');
    setSelectedProjectId('all');
  };

  const hasActiveFilters = searchQuery || 
    (selectedTag && selectedTag !== 'all') || 
    (selectedProjectId !== 'all');

  const handleCreateNoteFromTree = (context: { projectId?: string; milestoneId?: string; checklistItemId?: string }) => {
    setNoteContext(context);
    setShowCreateNote(true);
  };

  return (
    <div className="container mx-auto py-6 space-y-6">
      <PageHeader
        title="Knowledge Base"
        description="Save AI strategies and take notes on your projects for future reference"
        icon={BookOpen}
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <TabsList className="grid w-full sm:w-auto grid-cols-3">
            <TabsTrigger value="strategies" className="flex items-center gap-2">
              <Target className="h-4 w-4" />
              AI Strategies
            </TabsTrigger>
            <TabsTrigger value="notes" className="flex items-center gap-2">
              <BookOpen className="h-4 w-4" />
              Project Notes
            </TabsTrigger>
            <TabsTrigger value="study" className="flex items-center gap-2">
              <BookOpen className="h-4 w-4" />
              Study
            </TabsTrigger>
          </TabsList>

          {activeTab === 'notes' && (
            <Button onClick={() => setShowCreateNote(true)}>
              <Plus className="h-4 w-4 mr-2" />
              New Note
            </Button>
          )}
        </div>

        {/* Filters */}
        <Card>
          <CardHeader className="pb-4">
            <div className="flex items-center gap-2">
              <Filter className="h-5 w-5" />
              <CardTitle className="text-lg">Filters</CardTitle>
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  <X className="h-4 w-4 mr-1" />
                  Clear
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search by title, content, or linked items..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                <div className="w-full sm:w-48">
                  <Select value={selectedTag} onValueChange={setSelectedTag}>
                    <SelectTrigger>
                      <SelectValue placeholder="Filter by tag" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All tags</SelectItem>
                      {allTags.map(tag => (
                        <SelectItem key={tag} value={tag}>
                          {tag}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

                <div className="w-full sm:w-48">
                  <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Filter by project" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All projects</SelectItem>
                      {projects.map(project => (
                        <SelectItem key={project.id} value={project.id}>
                          {project.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
            </div>

            {hasActiveFilters && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>Active filters:</span>
                {searchQuery && (
                  <Badge variant="secondary">
                    Search: "{searchQuery}"
                  </Badge>
                )}
                {selectedTag && selectedTag !== 'all' && (
                  <Badge variant="secondary">
                    Tag: {selectedTag}
                  </Badge>
                )}
                {selectedProjectId !== 'all' && (
                  <Badge variant="secondary">
                    Project: {projects.find(p => p.id === selectedProjectId)?.title}
                  </Badge>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <TabsContent value="strategies" className="space-y-6">
          {strategiesLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[...Array(6)].map((_, i) => (
                <Card key={i} className="animate-pulse">
                  <CardHeader>
                    <div className="h-4 bg-muted rounded w-3/4"></div>
                    <div className="h-3 bg-muted rounded w-1/2"></div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="h-3 bg-muted rounded"></div>
                      <div className="h-3 bg-muted rounded w-5/6"></div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : filteredStrategies.length === 0 ? (
            <EmptyState
              title={strategies.length === 0 ? "No AI Strategies Saved" : "No Strategies Match Your Filters"}
              description={
                strategies.length === 0
                  ? "Visit the Analytics page and generate AI insights to save your first strategy."
                  : "Try adjusting your search terms or filters to find strategies."
              }
              icon={Target}
              action={
                strategies.length === 0 ? (
                  <Button asChild>
                    <a href="/analytics">Go to Analytics</a>
                  </Button>
                ) : (
                  <Button onClick={clearFilters}>Clear Filters</Button>
                )
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredStrategies.map(strategy => (
                <StrategyCard key={strategy.id} strategy={strategy} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="notes" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Project Tree */}
            <div className="space-y-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2">
                    <FolderOpen className="h-5 w-5" />
                    Project Explorer
                  </CardTitle>
                  <CardDescription>
                    View your projects and add notes to specific items
                  </CardDescription>
                </CardHeader>
              </Card>
              
              <ProjectNotesTree 
                selectedProjectId={selectedProjectId === 'all' ? undefined : selectedProjectId}
                onCreateNote={handleCreateNoteFromTree}
              />
            </div>

            {/* Notes Panel */}
            <div className="space-y-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2">
                    <BookOpen className="h-5 w-5" />
                    Notes
                  </CardTitle>
                  <CardDescription>
                    {filteredNotes.length} note{filteredNotes.length !== 1 ? 's' : ''} found
                  </CardDescription>
                </CardHeader>
              </Card>

              {notesLoading ? (
                <div className="space-y-4">
                  {[...Array(4)].map((_, i) => (
                    <Card key={i} className="animate-pulse">
                      <CardHeader>
                        <div className="h-4 bg-muted rounded w-3/4"></div>
                        <div className="h-3 bg-muted rounded w-1/2"></div>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-2">
                          <div className="h-3 bg-muted rounded"></div>
                          <div className="h-3 bg-muted rounded w-5/6"></div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : filteredNotes.length === 0 ? (
                <EmptyState
                  title={notes.length === 0 ? "No Project Notes Yet" : "No Notes Match Your Filters"}
                  description={
                    notes.length === 0
                      ? "Create your first note to start building your project knowledge base."
                      : "Try adjusting your search terms or filters to find notes."
                  }
                  icon={BookOpen}
                  action={
                    notes.length === 0 ? (
                      <Button onClick={() => setShowCreateNote(true)}>
                        <Plus className="h-4 w-4 mr-2" />
                        Create First Note
                      </Button>
                    ) : (
                      <Button onClick={clearFilters}>Clear Filters</Button>
                    )
                  }
                />
              ) : (
                <div className="space-y-4">
                  {filteredNotes.map(note => (
                    <ProjectNoteCard 
                      key={note.id} 
                      note={note} 
                      autoView={autoViewNoteId === note.id}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="study" className="space-y-6">
          <StudyTab notes={filteredNotes} />
        </TabsContent>
      </Tabs>

      <CreateNoteDialog 
        open={showCreateNote} 
        onOpenChange={setShowCreateNote}
        initialContext={noteContext}
      />
    </div>
  );
}