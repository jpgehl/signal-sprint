export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false

  const candidate = target as EventTarget & { tagName?: unknown; isContentEditable?: unknown }
  const tagName = typeof candidate.tagName === 'string' ? candidate.tagName.toUpperCase() : ''
  return tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT'
    || candidate.isContentEditable === true
}

export function isActivationKey(key: string): boolean {
  return key === 'Enter' || key === ' ' || key === 'Spacebar'
}