import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Clock, MoreVertical, Edit, Trash2, FolderOpen, Target, CheckCircle, X, Eye, Paperclip, Download, Image as ImageIcon, File, ExternalLink } from 'lucide-react';
import { format } from 'date-fns';
import type { ProjectNote } from '@/hooks/useProjectNotes';
import { useProjectNotes } from '@/hooks/useProjectNotes';
import { useNoteAttachments } from '@/hooks/useNoteAttachments';

interface ProjectNoteCardProps {
  note: ProjectNote;
  autoView?: boolean;
}

export function ProjectNoteCard({ note, autoView = false }: ProjectNoteCardProps) {
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showViewDialog, setShowViewDialog] = useState(autoView);
  const [editTitle, setEditTitle] = useState(note.title);
  const [editContent, setEditContent] = useState(note.content || '');
  const [editTags, setEditTags] = useState<string[]>(note.tags);
  const [newTag, setNewTag] = useState('');
  const [editLinks, setEditLinks] = useState<string[]>(note.links || []);
  const [newLink, setNewLink] = useState('');

  // Auto-open view dialog when autoView prop changes
  useEffect(() => {
    setShowViewDialog(autoView);
  }, [autoView]);

  const { updateNote, deleteNote, isLoading } = useProjectNotes();
  const { attachments, isLoading: attachmentsLoading, deleteAttachment, getDownloadUrl } = useNoteAttachments(note.id);

  const handleSaveEdit = () => {
    updateNote({
      id: note.id,
      updates: {
        title: editTitle,
        content: editContent,
        tags: editTags,
        links: editLinks
      }
    });
    setShowEditDialog(false);
  };

  const handleDelete = () => {
    if (confirm('Are you sure you want to delete this note?')) {
      deleteNote(note.id);
    }
  };

  const addTag = () => {
    if (newTag.trim() && !editTags.includes(newTag.trim())) {
      setEditTags([...editTags, newTag.trim()]);
      setNewTag('');
    }
  };

  const removeTag = (tagToRemove: string) => {
    setEditTags(editTags.filter(tag => tag !== tagToRemove));
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addTag();
    }
  };

  const addLink = () => {
    if (newLink.trim() && !editLinks.includes(newLink.trim())) {
      const urlPattern = /^(https?:\/\/)?([\da-z\.-]+)\.([a-z\.]{2,6})([\/\w \.-]*)*\/?$/;
      const url = newLink.trim();
      const formattedUrl = url.startsWith('http') ? url : `https://${url}`;
      
      if (urlPattern.test(url) || urlPattern.test(formattedUrl)) {
        setEditLinks([...editLinks, formattedUrl]);
        setNewLink('');
      }
    }
  };

  const removeLink = (linkToRemove: string) => {
    setEditLinks(editLinks.filter(link => link !== linkToRemove));
  };

  const handleLinkKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addLink();
    }
  };

  const getContextIcon = () => {
    if (note.checklist_item_title) return <CheckCircle className="h-4 w-4" />;
    if (note.milestone_title) return <Target className="h-4 w-4" />;
    if (note.project_title) return <FolderOpen className="h-4 w-4" />;
    return null;
  };

  const getContextText = () => {
    if (note.checklist_item_title) return `Task: ${note.checklist_item_title}`;
    if (note.milestone_title) return `Milestone: ${note.milestone_title}`;
    if (note.project_title) return `Project: ${note.project_title}`;
    return 'General Note';
  };

  const handleDownload = async (storagePath: string, fileName: string) => {
    try {
      const url = await getDownloadUrl(storagePath);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      console.error('Download error:', error);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith('image/')) {
      return <ImageIcon className="h-4 w-4" />;
    }
    return <File className="h-4 w-4" />;
  };

  return (
    <>
      <Card className="hover:shadow-md transition-shadow">
        <CardHeader className="pb-3">
          <div className="flex justify-between items-start">
            <div className="flex-1">
              <CardTitle className="text-lg line-clamp-2">{note.title}</CardTitle>
              <div className="flex items-center gap-2 mt-2 text-sm text-muted-foreground">
                 <Clock className="h-4 w-4" />
                {format(new Date(note.created_at), 'MMM d, yyyy')}
                {attachments.length > 0 && (
                  <>
                    <Paperclip className="h-4 w-4 ml-2" />
                    <span>{attachments.length} file{attachments.length !== 1 ? 's' : ''}</span>
                  </>
                )}
                {(note.links?.length || 0) > 0 && (
                  <>
                    <ExternalLink className="h-4 w-4 ml-2" />
                    <span>{note.links?.length} link{note.links?.length !== 1 ? 's' : ''}</span>
                  </>
                )}
              </div>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={() => setShowViewDialog(true)}>
                  <Eye className="h-4 w-4 mr-2" />
                  View Note
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setShowEditDialog(true)}>
                  <Edit className="h-4 w-4 mr-2" />
                  Edit Note
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleDelete} className="text-destructive">
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>

        <CardContent>
          <div className="flex items-center gap-2 mb-3 text-sm text-muted-foreground">
            {getContextIcon()}
            <span>{getContextText()}</span>
          </div>

          {note.content && (
            <p className="text-sm text-muted-foreground mb-3 line-clamp-4 whitespace-pre-wrap">
              {note.content}
            </p>
          )}

          {note.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {note.tags.map(tag => (
                <Badge key={tag} variant="outline" className="text-xs">
                  {tag}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* View Note Dialog */}
      <Dialog open={showViewDialog} onOpenChange={setShowViewDialog}>
        <DialogContent className="sm:max-w-[700px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {getContextIcon()}
              {note.title}
            </DialogTitle>
          </DialogHeader>

          <ScrollArea className="max-h-[60vh] pr-4">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                Created {format(new Date(note.created_at), 'MMM d, yyyy')}
              </div>

              <div className="text-sm text-muted-foreground">
                {getContextText()}
              </div>

              {note.content && (
                <div className="bg-muted/30 p-4 rounded-lg">
                  <div className="whitespace-pre-wrap text-sm">
                    {note.content}
                  </div>
                </div>
              )}

              {note.tags.length > 0 && (
                <div>
                  <Label className="text-sm font-medium">Tags</Label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {note.tags.map(tag => (
                      <Badge key={tag} variant="outline" className="text-xs">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* Links Section */}
              {(note.links?.length || 0) > 0 && (
                <div>
                  <Label className="text-sm font-medium flex items-center gap-2">
                    <ExternalLink className="h-4 w-4" />
                    Links ({note.links?.length})
                  </Label>
                  <div className="space-y-2 mt-2">
                    {note.links?.map((link, index) => (
                      <div key={index} className="flex items-center gap-2 p-2 border rounded-lg">
                        <ExternalLink className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                        <a 
                          href={link} 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          className="text-sm text-primary hover:underline truncate flex-1"
                        >
                          {link}
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Attachments Section */}
              {attachments.length > 0 && !attachmentsLoading && (
                <div>
                  <Label className="text-sm font-medium flex items-center gap-2">
                    <Paperclip className="h-4 w-4" />
                    Attachments ({attachments.length})
                  </Label>
                  <div className="space-y-2 mt-2">
                    {attachments.map((attachment) => (
                      <div key={attachment.id} className="flex items-center justify-between p-2 border rounded-lg">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          {getFileIcon(attachment.file_type)}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{attachment.file_name}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatFileSize(attachment.file_size)} • {format(new Date(attachment.created_at), 'MMM d, yyyy')}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDownload(attachment.storage_path, attachment.file_name)}
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="sm">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete Attachment</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Are you sure you want to delete "{attachment.file_name}"? This action cannot be undone.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => deleteAttachment(attachment.id)}
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                >
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowViewDialog(false)}>
              Close
            </Button>
            <Button onClick={() => {
              setShowViewDialog(false);
              setShowEditDialog(true);
            }}>
              <Edit className="h-4 w-4 mr-2" />
              Edit Note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Note Dialog */}

      <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Edit Note</DialogTitle>
          </DialogHeader>

          <ScrollArea className="max-h-[60vh] pr-4">
            <div className="space-y-4">
              <div>
                <Label htmlFor="edit-title">Title</Label>
                <Input
                  id="edit-title"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1"
                />
              </div>

              <div>
                <Label htmlFor="edit-content">Content</Label>
                <Textarea
                  id="edit-content"
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="mt-1 min-h-[150px] max-h-[300px] resize-none"
                  placeholder="Add your notes here..."
                />
              </div>

              <div>
                <Label htmlFor="edit-tags">Tags</Label>
                <div className="mt-1 space-y-2">
                  <Input
                    id="edit-tags"
                    value={newTag}
                    onChange={(e) => setNewTag(e.target.value)}
                    onKeyPress={handleKeyPress}
                    placeholder="Add tags..."
                  />
                  {editTags.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {editTags.map((tag) => (
                        <Badge key={tag} variant="secondary" className="flex items-center gap-1">
                          {tag}
                          <button
                            onClick={() => removeTag(tag)}
                            className="ml-1 hover:bg-destructive/20 rounded-full p-0.5"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <Label htmlFor="edit-links">Links</Label>
                <div className="mt-1 space-y-2">
                  <Input
                    id="edit-links"
                    value={newLink}
                    onChange={(e) => setNewLink(e.target.value)}
                    onKeyPress={handleLinkKeyPress}
                    placeholder="Add a link (e.g., https://example.com)..."
                  />
                  {editLinks.length > 0 && (
                    <div className="space-y-2">
                      {editLinks.map((link, index) => (
                        <div key={index} className="flex items-center justify-between p-2 border rounded-lg">
                          <a 
                            href={link} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="text-sm text-primary hover:underline truncate flex-1"
                          >
                            {link}
                          </a>
                          <button
                            onClick={() => removeLink(link)}
                            className="ml-2 hover:bg-destructive/20 rounded-full p-1"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </ScrollArea>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveEdit} disabled={!editTitle.trim() || isLoading}>
              {isLoading ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}