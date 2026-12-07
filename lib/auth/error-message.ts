/**
 * Convert the stable error identifiers emitted by NextAuth into safe, useful
 * messages. Never render a provider's raw callback error because it can expose
 * implementation detail and is not suitable for users.
 */
export function getAuthErrorMessage(error?: string): string | undefined {
  switch (error) {
    case "account_suspended":
      return "This account has been suspended by an administrator. Access has been disabled.";
    case "session_revoked":
      return "Your session was revoked by an administrator. Please sign in again to continue.";
    case "session_expired":
      return "Your verification session expired. Please verify your identity again.";
    case "AccessDenied":
      return "Sign-in was cancelled or access was not granted. Please try again.";
    case "OAuthSignin":
      return "We could not start social sign-in. Please try again or continue with phone or email.";
    case "OAuthCallback":
    case "Callback":
      return "Social sign-in could not be completed. Please try again.";
    case "OAuthAccountNotLinked":
      return "This social account is linked to a different Homyz account. Sign in to that account or use another method.";
    case "OAuthCreateAccount":
      return "We could not create your social sign-in. Please try again or continue with phone or email.";
    case "Configuration":
      return "Social sign-in is unavailable in this environment. Please continue with phone or email.";
    default:
      return undefined;
  }
}
