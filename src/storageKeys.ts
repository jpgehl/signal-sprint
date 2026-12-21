import { COURSE_VERSION } from './game'

export function courseStorageKey(name: string, version = COURSE_VERSION): string {
  return `signal-sprint-course-${version}-${name}-v1`
}