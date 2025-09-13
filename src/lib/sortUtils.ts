import { parseFlexibleDate } from './dateHierarchy';

export type SortableItem = {
  id: string;
  due_date?: string | null;
  start_date?: string | null;
  inserted_at?: string;
  created_at?: string;
  order_index?: number | null;
};

/**
 * Sort items by custom order (drag-and-drop), then auto-sort by due dates or creation date
 */
export function sortItems<T extends SortableItem>(items: T[]): T[] {
  // Check if ANY item has a custom order_index set (indicating manual ordering is active)
  const hasManualOrdering = items.some(item => (item.order_index ?? null) !== null && item.order_index !== 0);
  
  if (hasManualOrdering) {
    // Use manual ordering - sort by order_index, with fallback to auto-sort for items without order_index
    return [...items].sort((a, b) => {
      const aOrder = a.order_index ?? 9999; // Items without order_index go to end
      const bOrder = b.order_index ?? 9999;
      
      if (aOrder !== bOrder) {
        return aOrder - bOrder;
      }
      
      // If same order_index (including both being 9999), use auto-sort as tiebreaker
      return autoSort(a, b);
    });
  }
  
  // Use automatic sorting when no manual ordering is detected
  return [...items].sort(autoSort);
}

/**
 * Auto-sort logic: nearest due date first, then most recently created
 */
function autoSort<T extends SortableItem>(a: T, b: T): number {
  // Get effective due dates (prioritize due_date over start_date)
  const aDue = a.due_date || a.start_date;
  const bDue = b.due_date || b.start_date;
  
  // If both have due dates, sort by nearest due date (ascending)
  if (aDue && bDue) {
    const aDate = parseFlexibleDate(aDue);
    const bDate = parseFlexibleDate(bDue);
    return aDate.getTime() - bDate.getTime();
  }
  
  // If only one has a due date, it comes first
  if (aDue && !bDue) return -1;
  if (!aDue && bDue) return 1;
  
  // Neither has due dates, sort by most recently created (descending)
  const aCreated = a.inserted_at || a.created_at;
  const bCreated = b.inserted_at || b.created_at;
  
  if (aCreated && bCreated) {
    const aDate = new Date(aCreated);
    const bDate = new Date(bCreated);
    return bDate.getTime() - aDate.getTime(); // Most recent first
  }
  
  // Fallback: maintain original order
  return 0;
}

/**
 * Update order indices for items after drag and drop
 */
export function updateOrderIndices<T extends SortableItem>(
  items: T[],
  activeId: string,
  overId: string
): { updatedItems: T[]; orderUpdates: { id: string; order_index: number }[] } {
  const oldIndex = items.findIndex(item => item.id === activeId);
  const newIndex = items.findIndex(item => item.id === overId);
  
  if (oldIndex === -1 || newIndex === -1) {
    return { updatedItems: items, orderUpdates: [] };
  }
  
  // Create new array with reordered items
  const reorderedItems = [...items];
  const [movedItem] = reorderedItems.splice(oldIndex, 1);
  reorderedItems.splice(newIndex, 0, movedItem);
  
  // Assign new order indices starting from 1 (not 0) to indicate manual ordering
  const updatedItems = reorderedItems.map((item, index) => ({
    ...item,
    order_index: index + 1
  }));
  
  // Create array of order updates for database
  const orderUpdates = updatedItems.map((item, index) => ({
    id: item.id,
    order_index: index + 1
  }));
  
  return { updatedItems, orderUpdates };
}

/**
 * Reset items to automatic ordering (clear order_index values)
 */
export function resetToAutoOrder<T extends SortableItem>(
  items: T[]
): { id: string; order_index: number | null }[] {
  return items.map(item => ({
    id: item.id,
    order_index: null
  }));
}