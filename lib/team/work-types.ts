export type TeamDepartment = { id: string; name: string; slug: string };
export type WorkStatus = 'draft' | 'review' | 'approved' | 'published' | 'todo' | 'doing' | 'done';
export type WorkItem = {
  id: string;
  author_id: string;
  title: string;
  summary: string;
  body: string;
  status: WorkStatus;
  review_note: string;
  revision: number;
};

export type WorkListItem = Pick<WorkItem, 'id' | 'title' | 'status'> & { updated_at: string; author_name: string | null };

