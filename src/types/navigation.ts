export type IconName =
  | 'dashboard'
  | 'tasks'
  | 'projects'
  | 'team'
  | 'bell'
  | 'user'
  | 'users'
  | 'logout'
  | 'menu'
  | 'close'
  | 'eye'
  | 'eye-off'
  | 'arrow-right'
  | 'lock'
  | 'check'
  | 'clock'
  | 'folder'
  | 'shield'

export type NavItem = {
  to: string
  label: string
  icon: IconName
  end?: boolean
}

export type NavGroup = {
  label: string
  items: NavItem[]
}
