export function pushKeyMatches(current: ArrayBuffer | null, desired: Uint8Array): boolean {
  if (!current) return false;
  const existing = new Uint8Array(current);
  return existing.length === desired.length && existing.every((value, i) => value === desired[i]);
}
export function loginErrorMessage(code?: string) {
  if (code === 'email_address_not_authorized') return 'Dịch vụ email chưa cho phép địa chỉ này. Quản trị viên cần cấu hình gửi email cho người dùng.';
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') return 'Đã đạt giới hạn gửi email. Vui lòng chờ rồi thử lại.';
  return 'Chưa gửi được liên kết đăng nhập. Kiểm tra email, kết nối mạng và thử lại.';
}
export function pushTestErrorMessage(code?: string) {
  if (code === 'test_rate_limit') return 'Đã gửi thử trong phút này. Hãy chờ một phút trước khi thử lại.';
  if (code === 'subscription_expired' || code === 'subscription_not_found') return 'Đăng ký thông báo trên thiết bị đã hết hạn. Bật lại nhắc nền rồi thử lại.';
  if (code === 'authentication_required') return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để gửi thử.';
  if (code === 'notifications_disabled') return 'Hãy bật nhắc nền trước khi gửi thông báo thử.';
  return 'Dịch vụ chưa gửi được thông báo thử. Vui lòng thử lại sau.';
}
export async function readyServiceWorker(timeoutMs = 12000): Promise<ServiceWorkerRegistration> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('service_worker_unavailable')), timeoutMs); }),
    ]);
  } finally { clearTimeout(timer); }
}
