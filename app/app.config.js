/**
 * Konfigurasi dinamis di atas app.json (2.5.2).
 *
 * google-services.json (Firebase, untuk push Android) tidak masuk git. Di EAS Build
 * file-nya disimpan sebagai variabel lingkungan bertipe file:
 *   eas env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json \
 *     --environment production --environment preview --environment development --visibility secret
 * EAS mengisi GOOGLE_SERVICES_JSON dengan path file sementara; build lokal memakai ./google-services.json.
 */
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? config.android?.googleServicesFile,
  },
});
