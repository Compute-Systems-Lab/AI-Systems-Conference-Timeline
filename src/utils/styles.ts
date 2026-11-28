import type { DeadlineStatus, Rank } from '../types/conference';

export function getRankBadgeClasses(rank: Rank): string {
  switch (rank) {
    case 'A*':
      return 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/70 dark:text-purple-200 dark:border-purple-700/80';
    case 'A':
      return 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-950/70 dark:text-blue-200 dark:border-blue-700/80';
    case 'B':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700/80';
    case 'C':
      return 'bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
  }
}

export function getStatusBadgeClasses(status: DeadlineStatus): string {
  switch (status) {
    case 'upcoming':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80';
    case 'approaching':
      return 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/80';
    case 'urgent':
      return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/80';
    case 'expired':
      return 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800/80 dark:text-slate-400 dark:border-slate-700';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
  }
}

export function getStatusDotClasses(status: DeadlineStatus): string {
  switch (status) {
    case 'upcoming':
      return 'bg-emerald-500 ring-emerald-200 dark:ring-emerald-900';
    case 'approaching':
      return 'bg-orange-500 ring-orange-200 dark:ring-orange-900';
    case 'urgent':
      return 'bg-red-500 ring-red-200 dark:ring-red-900';
    case 'expired':
      return 'bg-slate-400 ring-slate-200 dark:bg-slate-600 dark:ring-slate-800';
    default:
      return 'bg-slate-400 ring-slate-200 dark:ring-slate-800';
  }
}

export function getStatusLabel(status: DeadlineStatus): string {
  switch (status) {
    case 'upcoming':
      return 'Upcoming';
    case 'approaching':
      return 'Approaching';
    case 'urgent':
      return 'Urgent';
    case 'expired':
      return 'Expired';
    default:
      return 'TBD';
  }
}
