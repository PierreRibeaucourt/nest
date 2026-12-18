import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { isNative } from './native'
import { getPrefs } from './prefs'

/** Vibrations : la vraie, fine, dans l'app Android ; celle du navigateur ailleurs. */

const on = () => getPrefs().vibration

/** Une coche, un toucher. */
export function tap() {
  if (!on()) return
  if (isNative) void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
  else navigator.vibrate?.(8)
}

/** Un cran de roue (choix de l'heure) : très léger, dans l'app Android seulement. */
let turning = false
export function tick() {
  if (!on() || !isNative) return
  if (!turning) {
    turning = true
    void Haptics.selectionStart().catch(() => {})
  }
  void Haptics.selectionChanged().catch(() => {})
}

/** La roue s'est arrêtée. */
export function tickEnd() {
  if (!turning) return
  turning = false
  void Haptics.selectionEnd().catch(() => {})
}

/** Une tâche faite. */
export function done() {
  if (!on()) return
  if (isNative) void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {})
  else navigator.vibrate?.(14)
}

/** La journée bouclée : une double vibration. */
export function cheer() {
  if (!on()) return
  if (isNative) void Haptics.notification({ type: NotificationType.Success }).catch(() => {})
  else navigator.vibrate?.([18, 70, 26])
}
