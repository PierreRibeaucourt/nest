import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'fr.ribeaucourt.nest',
  appName: 'Nest',
  webDir: 'dist',
  android: {
    backgroundColor: '#f7f1e8',
  },
  plugins: {
    // Plein écran sous les barres d'Android ; l'app laisse la place avec --safe-area-inset-* (index.css).
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_nest',
      iconColor: '#7a3f5e',
    },
    // Mises à jour de l'interface : l'app les cherche elle-même (src/lib/updater.ts), sans le service de Capgo.
    CapacitorUpdater: {
      autoUpdate: false,
      // Aucune statistique envoyée à Capgo (par défaut, le module lui envoie les évènements et les erreurs).
      statsUrl: '',
      appReadyTimeout: 15000,
      resetWhenUpdate: true,
    },
  },
}

export default config
