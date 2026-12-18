// Els App — Notification Service Extension (2.5.2)
// Mengunduh gambar push (Expo `richContent.image` → userInfo.body._richContent.image)
// lalu melampirkannya. Gagal / lambat → notifikasi tetap tampil sebagai teks.
import UserNotifications

final class NotificationService: UNNotificationServiceExtension {
  private var contentHandler: ((UNNotificationContent) -> Void)?
  private var content: UNMutableNotificationContent?
  private var delivered = false
  private let lock = NSLock()

  /** Kirim konten sekali saja (unduhan selesai atau waktu habis — mana yang duluan). */
  private func finish() {
    lock.lock()
    defer { lock.unlock() }
    guard !delivered, let handler = contentHandler, let content = content else { return }
    delivered = true
    handler(content)
  }

  override func didReceive(_ request: UNNotificationRequest,
                           withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
    self.contentHandler = contentHandler
    guard let content = request.content.mutableCopy() as? UNMutableNotificationContent else {
      contentHandler(request.content)
      return
    }
    self.content = content

    guard let body = request.content.userInfo["body"] as? [String: Any],
          let rich = body["_richContent"] as? [String: Any],
          let urlString = rich["image"] as? String,
          let url = URL(string: urlString),
          url.scheme == "https" else {
      finish()
      return
    }

    let task = URLSession.shared.downloadTask(with: url) { [weak self] location, response, _ in
      defer { self?.finish() }
      guard let location = location else { return }
      let mime = (response as? HTTPURLResponse)?.mimeType ?? ""
      let ext = mime.contains("png") ? "png" : mime.contains("gif") ? "gif" : "jpg"
      let target = URL(fileURLWithPath: NSTemporaryDirectory())
        .appendingPathComponent(UUID().uuidString)
        .appendingPathExtension(ext)
      do {
        try FileManager.default.moveItem(at: location, to: target)
        let attachment = try UNNotificationAttachment(identifier: "image", url: target, options: nil)
        content.attachments = [attachment]
      } catch {
        // tanpa gambar
      }
    }
    task.resume()
  }

  override func serviceExtensionTimeWillExpire() {
    finish()
  }
}
