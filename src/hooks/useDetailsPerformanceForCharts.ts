import { useTasksWithPerformance, type TaskRowWithPerformance } from './useTasksWithPerformance';
import { useAnalyticsFilters } from './useAnalyticsFilters';
import { useMemo } from 'react';

export interface PerformanceChartData {
  // Available projects for filtering
  availableProjects: {
    id: string;
    name: string;
  }[];
  
  // Raw task data for component-level filtering
  tasksWithStatus: {
    taskId: string;
    taskName: string;
    projectId: string;
    projectName: string;
    status: string;
    actualMinutes: number;
    estimatedMinutes: number;
    efficiency: number;
    varianceMinutes: number;
    varianceHours: number;
  }[];
  
  // All projects data (global)
  allTaskStatusDistribution: {
    name: string;
    value: number;
    color: string;
  }[];
  
  allTaskEfficiencyScatter: {
    actual: number;
    estimated: number;
    taskName: string;
    status: string;
    projectName: string;
    efficiency: number;
    varianceHours: number;
  }[];
  
  // Filterable data (respects project filters)
  taskStatusDistribution: {
    name: string;
    value: number;
    color: string;
  }[];
  
  taskEfficiencyScatter: {
    actual: number;
    estimated: number;
    taskName: string;
    status: string;
    projectName: string;
    efficiency: number;
    varianceHours: number;
  }[];
  
  milestonePerformance: {
    milestoneName: string;
    projectName: string;
    actualHours: number;
    estimatedHours: number;
    efficiency: number;
    taskCount: number;
    projectColor: string;
    varianceHours: number;
  }[];
  
  // New variance by milestone chart data
  milestoneVariance: {
    milestoneName: string;
    projectName: string;
    varianceHours: number;
    actualHours: number;
    estimatedHours: number;
    projectColor: string;
  }[];
  
  projectEfficiency: {
    projectName: string;
    actualHours: number;
    estimatedHours: number;
    efficiency: number;
    taskCount: number;
    color: string;
    varianceHours: number;
  }[];
}

const STATUS_COLORS = {
  'ahead': '#22c55e',
  'on-track': '#3b82f6',
  'at-risk': '#f59e0b',
  'overrun': '#ef4444',
  'done': '#10b981',
  'unknown': '#6b7280'
};

export function useDetailsPerformanceForCharts(): {
  data: PerformanceChartData | null;
  loading: boolean;
  error: any;
  hasProjectFilter: boolean;
} {
  const { data: allTasks, loading, error } = useTasksWithPerformance();
  const { filters } = useAnalyticsFilters();
  
  const hasProjectFilter = filters.projectIds.length > 0;
  
  const chartData = useMemo((): PerformanceChartData | null => {
    if (!allTasks || allTasks.length === 0) return null;
    
    // Get available projects (from all tasks, not just filtered)
    const projectsMap = new Map<string, string>();
    allTasks.forEach(task => {
      if (task.project_id && task.project_title) {
        projectsMap.set(task.project_id, task.project_title);
      }
    });
    
    const availableProjects = Array.from(projectsMap.entries()).map(([id, name]) => ({
      id,
      name
    })).sort((a, b) => a.name.localeCompare(b.name));
    
    // Create raw task data for component-level filtering
    const tasksWithStatus = allTasks.map(task => {
      const actualMinutes = task.actual_minutes || 0;
      const estimatedMinutes = task.est_minutes || 0;
      const varianceMinutes = actualMinutes - estimatedMinutes;
      const varianceHours = Math.round(varianceMinutes / 60 * 100) / 100;
      
      return {
        taskId: task.checklist_id,
        taskName: task.task_title || 'Unknown',
        projectId: task.project_id || '',
        projectName: task.project_title || 'Unknown Project',
        status: task.performance.status,
        actualMinutes,
        estimatedMinutes,
        efficiency: estimatedMinutes > 0 && actualMinutes >= 0
          ? Math.round((actualMinutes / estimatedMinutes) * 100) 
          : 0,
        varianceMinutes,
        varianceHours
      };
    });
    
    // Filter tasks by project if filters are applied for filtered charts only
    const filteredTasks = hasProjectFilter 
      ? allTasks.filter(task => filters.projectIds.includes(task.project_id!))
      : allTasks;
    
    // 1. All Task Status Distribution (global)
    const allStatusMap = new Map<string, number>();
    allTasks.forEach(task => {
      const status = task.performance.status;
      allStatusMap.set(status, (allStatusMap.get(status) || 0) + 1);
    });
    
    const allTaskStatusDistribution = Array.from(allStatusMap.entries()).map(([status, count]) => ({
      name: status.charAt(0).toUpperCase() + status.slice(1).replace('-', ' '),
      value: count,
      color: STATUS_COLORS[status as keyof typeof STATUS_COLORS] || '#6b7280'
    })).sort((a, b) => b.value - a.value);

    // 2. Filtered Task Status Distribution
    const filteredStatusMap = new Map<string, number>();
    filteredTasks.forEach(task => {
      const status = task.performance.status;
      filteredStatusMap.set(status, (filteredStatusMap.get(status) || 0) + 1);
    });
    
    const taskStatusDistribution = Array.from(filteredStatusMap.entries()).map(([status, count]) => ({
      name: status.charAt(0).toUpperCase() + status.slice(1).replace('-', ' '),
      value: count,
      color: STATUS_COLORS[status as keyof typeof STATUS_COLORS] || '#6b7280'
    })).sort((a, b) => b.value - a.value);
    
    // 3. All Task Efficiency Scatter (global)
    const allTaskEfficiencyScatter = allTasks
      .filter(task => task.est_minutes && task.est_minutes > 0)
      .map(task => {
        const actualMinutes = task.actual_minutes || 0;
        const estimatedMinutes = task.est_minutes || 0;
        const actual = Math.round(actualMinutes / 60 * 100) / 100;
        const estimated = Math.round(estimatedMinutes / 60 * 100) / 100;
        
        const varianceHours = Math.round((actualMinutes - estimatedMinutes) / 60 * 100) / 100;
        
        return {
          actual: isNaN(actual) ? 0 : Math.max(0, actual),
          estimated: isNaN(estimated) ? 0 : Math.max(0, estimated),
          taskName: task.task_title || 'Unknown',
          status: task.performance.status,
          projectName: task.project_title || 'Unknown Project',
          efficiency: estimatedMinutes > 0 && actualMinutes >= 0
            ? Math.round((actualMinutes / estimatedMinutes) * 100) 
            : 0,
          varianceHours
        };
      })
      .filter(item => item.estimated > 0 && !isNaN(item.estimated) && !isNaN(item.actual))
      .slice(0, 100); // Limit for performance

    // 4. Filtered Task Efficiency Scatter
    const taskEfficiencyScatter = filteredTasks
      .filter(task => task.est_minutes && task.est_minutes > 0)
      .map(task => {
        const actualMinutes = task.actual_minutes || 0;
        const estimatedMinutes = task.est_minutes || 0;
        const actual = Math.round(actualMinutes / 60 * 100) / 100;
        const estimated = Math.round(estimatedMinutes / 60 * 100) / 100;
        
        const varianceHours = Math.round((actualMinutes - estimatedMinutes) / 60 * 100) / 100;
        
        return {
          actual: isNaN(actual) ? 0 : Math.max(0, actual),
          estimated: isNaN(estimated) ? 0 : Math.max(0, estimated),
          taskName: task.task_title || 'Unknown',
          status: task.performance.status,
          projectName: task.project_title || 'Unknown Project',
          efficiency: estimatedMinutes > 0 && actualMinutes >= 0
            ? Math.round((actualMinutes / estimatedMinutes) * 100) 
            : 0,
          varianceHours
        };
      })
      .filter(item => item.estimated > 0 && !isNaN(item.estimated) && !isNaN(item.actual))
      .slice(0, 100); // Limit for performance
    
    // 5. Milestone Performance (filtered by projects)
    const milestoneMap = new Map<string, {
      milestoneName: string;
      projectName: string;
      actualMinutes: number;
      estimatedMinutes: number;
      taskCount: number;
      projectColor: string;
    }>();
    
    filteredTasks.forEach(task => {
      const key = `${task.milestone_id}-${task.project_id}`;
      const existing = milestoneMap.get(key) || {
        milestoneName: task.milestone_title || 'Unknown Milestone',
        projectName: task.project_title || 'Unknown Project',
        actualMinutes: 0,
        estimatedMinutes: 0,
        taskCount: 0,
        projectColor: task.project_color || '#6b7280'
      };
      
      const actualMinutes = task.actual_minutes || 0;
      const estimatedMinutes = task.est_minutes || 0;
      
      existing.actualMinutes += isNaN(actualMinutes) ? 0 : actualMinutes;
      existing.estimatedMinutes += isNaN(estimatedMinutes) ? 0 : estimatedMinutes;
      existing.taskCount += 1;
      
      milestoneMap.set(key, existing);
    });
    
    const milestonePerformance = Array.from(milestoneMap.values())
      .filter(milestone => milestone.actualMinutes > 0 || milestone.estimatedMinutes > 0)
      .map(milestone => {
        const actualMinutes = milestone.actualMinutes || 0;
        const estimatedMinutes = milestone.estimatedMinutes || 0;
        const actualHours = Math.round(actualMinutes / 60 * 100) / 100;
        const estimatedHours = Math.round(estimatedMinutes / 60 * 100) / 100;
        
        const varianceHours = Math.round((actualMinutes - estimatedMinutes) / 60 * 100) / 100;
        
        return {
          milestoneName: milestone.milestoneName,
          projectName: milestone.projectName,
          actualHours: isNaN(actualHours) ? 0 : Math.max(0, actualHours),
          estimatedHours: isNaN(estimatedHours) ? 0 : Math.max(0, estimatedHours),
          efficiency: estimatedMinutes > 0 && actualMinutes >= 0
            ? Math.round((actualMinutes / estimatedMinutes) * 100) 
            : 0,
          taskCount: milestone.taskCount,
          projectColor: milestone.projectColor,
          varianceHours
        };
      })
      .sort((a, b) => b.actualHours - a.actualHours)
      .slice(0, 20); // Limit for readability
    
    // Create milestone variance chart data
    const milestoneVariance = milestonePerformance
      .map(milestone => ({
        milestoneName: milestone.milestoneName,
        projectName: milestone.projectName,
        varianceHours: milestone.varianceHours,
        actualHours: milestone.actualHours,
        estimatedHours: milestone.estimatedHours,
        projectColor: milestone.projectColor
      }))
      .sort((a, b) => Math.abs(b.varianceHours) - Math.abs(a.varianceHours));
    
    // 6. Project Efficiency (filtered by projects)
    const projectMap = new Map<string, {
      projectName: string;
      actualMinutes: number;
      estimatedMinutes: number;
      taskCount: number;
      color: string;
    }>();
    
    filteredTasks.forEach(task => {
      const projectId = task.project_id!;
      const existing = projectMap.get(projectId) || {
        projectName: task.project_title || 'Unknown Project',
        actualMinutes: 0,
        estimatedMinutes: 0,
        taskCount: 0,
        color: task.project_color || '#6b7280'
      };
      
      const actualMinutes = task.actual_minutes || 0;
      const estimatedMinutes = task.est_minutes || 0;
      
      existing.actualMinutes += isNaN(actualMinutes) ? 0 : actualMinutes;
      existing.estimatedMinutes += isNaN(estimatedMinutes) ? 0 : estimatedMinutes;
      existing.taskCount += 1;
      
      projectMap.set(projectId, existing);
    });
    
    const projectEfficiency = Array.from(projectMap.values())
      .filter(project => project.actualMinutes > 0 || project.estimatedMinutes > 0)
      .map(project => {
        const actualMinutes = project.actualMinutes || 0;
        const estimatedMinutes = project.estimatedMinutes || 0;
        const actualHours = Math.round(actualMinutes / 60 * 100) / 100;
        const estimatedHours = Math.round(estimatedMinutes / 60 * 100) / 100;
        
        const varianceHours = Math.round((actualMinutes - estimatedMinutes) / 60 * 100) / 100;
        
        return {
          projectName: project.projectName,
          actualHours: isNaN(actualHours) ? 0 : Math.max(0, actualHours),
          estimatedHours: isNaN(estimatedHours) ? 0 : Math.max(0, estimatedHours),
          efficiency: estimatedMinutes > 0 && actualMinutes >= 0
            ? Math.round((actualMinutes / estimatedMinutes) * 100) 
            : 0,
          taskCount: project.taskCount,
          color: project.color,
          varianceHours
        };
      })
      .sort((a, b) => b.actualHours - a.actualHours);
    
    return {
      availableProjects,
      tasksWithStatus,
      allTaskStatusDistribution,
      allTaskEfficiencyScatter,
      taskStatusDistribution,
      taskEfficiencyScatter,
      milestonePerformance,
      milestoneVariance,
      projectEfficiency
    };
  }, [allTasks, filters.projectIds, hasProjectFilter]);
  
  return {
    data: chartData,
    loading,
    error,
    hasProjectFilter
  };
}