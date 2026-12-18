/**
 * iOS Notification Service Extension (2.5.2) — menampilkan gambar di push iPhone
 * (Expo push `richContent.image`). Dibangun oleh plugin @bacons/apple-targets.
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = () => ({
  type: 'notification-service',
  deploymentTarget: '15.1',
  entitlements: {},
});
