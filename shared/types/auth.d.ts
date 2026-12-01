declare module '#auth-utils' {
  interface User { id: string; login: string; role: string }
  interface SecureSessionData { token: string; csrf: string }
}
export {}
