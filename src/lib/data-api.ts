import { dataClient } from './neon-data'

export type AppRole = 'admin' | 'manager' | 'employee'
export type ProjectStatus = 'planned' | 'active' | 'paused' | 'completed' | 'archived'
export type TaskStatus = 'backlog' | 'planned' | 'in_progress' | 'review' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high' | 'critical'

export type Profile = {
  id: string
  email: string
  full_name: string | null
  role: AppRole
  is_active: boolean
}

export type Project = {
  id: string
  name: string
  description: string | null
  status: ProjectStatus
  manager_id: string | null
  start_date: string | null
  due_date: string | null
  allow_member_task_creation: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export type Task = {
  id: string
  number: number | string
  task_key: string
  project_id: string
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  assignee_id: string | null
  created_by: string | null
  due_date: string | null
  tags: string[]
  created_at: string
  updated_at: string
  completed_at: string | null
}

export type TaskComment = {
  id: string
  task_id: string
  author_id: string
  body: string
  created_at: string
}

export type ProjectMember = {
  project_id: string
  user_id: string
}

export type ProjectInput = Pick<Project, 'name' | 'description' | 'status' | 'manager_id' | 'start_date' | 'due_date' | 'allow_member_task_creation'> & {
  created_by: string
}

export type TaskInput = Pick<Task, 'project_id' | 'title' | 'description' | 'status' | 'priority' | 'assignee_id' | 'due_date'> & {
  created_by: string
}

type QueryResult<T> = {
  data: T | null
  error: { message: string } | null
}

function requireClient() {
  if (!dataClient) {
    throw new Error('Neon Data API не настроен.')
  }
  return dataClient
}

async function run<T>(builder: PromiseLike<unknown>): Promise<T> {
  const result = (await builder) as QueryResult<T>

  if (result.error) {
    throw new Error(result.error.message)
  }
  if (result.data === null) {
    throw new Error('Data API вернул пустой ответ.')
  }

  return result.data
}

const projectColumns =
  'id,name,description,status,manager_id,start_date,due_date,allow_member_task_creation,created_by,created_at,updated_at'
const taskColumns =
  'id,number,task_key,project_id,title,description,status,priority,assignee_id,created_by,due_date,tags,created_at,updated_at,completed_at'
const profileColumns = 'id,email,full_name,role,is_active'
const commentColumns = 'id,task_id,author_id,body,created_at'
const memberColumns = 'project_id,user_id'

export async function listProjects(): Promise<Project[]> {
  const client = requireClient()
  return run<Project[]>(client.from('projects').select(projectColumns).order('created_at', { ascending: false }))
}

export async function createProject(values: ProjectInput): Promise<Project> {
  const client = requireClient()
  const rows = await run<Project[]>(client.from('projects').insert(values).select(projectColumns))
  return rows[0]
}

export async function updateProject(id: string, patch: Partial<ProjectInput>): Promise<Project> {
  const client = requireClient()
  const rows = await run<Project[]>(client.from('projects').update(patch).eq('id', id).select(projectColumns))
  return rows[0]
}

export async function listTasks(): Promise<Task[]> {
  const client = requireClient()
  return run<Task[]>(client.from('tasks').select(taskColumns).order('created_at', { ascending: false }))
}

export async function createTask(values: TaskInput): Promise<Task> {
  const client = requireClient()
  const rows = await run<Task[]>(client.from('tasks').insert(values).select(taskColumns))
  return rows[0]
}

export async function updateTask(id: string, patch: Partial<TaskInput> & { status?: TaskStatus }): Promise<Task> {
  const client = requireClient()
  const rows = await run<Task[]>(client.from('tasks').update(patch).eq('id', id).select(taskColumns))
  return rows[0]
}

export async function listProfiles(): Promise<Profile[]> {
  const client = requireClient()
  return run<Profile[]>(client.from('profiles').select(profileColumns).order('full_name', { ascending: true }))
}

export async function listProjectMembers(projectId: string): Promise<string[]> {
  const client = requireClient()
  const rows = await run<ProjectMember[]>(
    client.from('project_members').select(memberColumns).eq('project_id', projectId),
  )
  return rows.map((row) => row.user_id)
}

export async function listComments(taskId: string): Promise<TaskComment[]> {
  const client = requireClient()
  return run<TaskComment[]>(
    client.from('comments').select(commentColumns).eq('task_id', taskId).order('created_at', { ascending: true }),
  )
}

export async function addComment(taskId: string, authorId: string, body: string): Promise<TaskComment> {
  const client = requireClient()
  const rows = await run<TaskComment[]>(
    client.from('comments').insert({ task_id: taskId, author_id: authorId, body }).select(commentColumns),
  )
  return rows[0]
}
