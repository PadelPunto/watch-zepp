// The app version from app.json ("2.0.0"), as on the options' "Über Padel Punto" card and the info
// page; '' if the watch cannot tell.
import { getPackageInfo } from '@zos/app'

export function appVersion() {
  try {
    const v = getPackageInfo().version
    return typeof v === 'string' ? v : v.name
  } catch (e) {
    return ''
  }
}
